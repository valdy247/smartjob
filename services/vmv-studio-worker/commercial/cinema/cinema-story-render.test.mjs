import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { renderCinemaStoryboard } from "./cinema-story-render.mjs";
import { audioReceipt, gatewayReceipt, recordCinemaReceipt } from "./cinema-meter.mjs";

const line = { speaker: 1, text: "Bueno, mamá, nos vemos luego." };
const scene = (seconds, dialogue) => ({ seconds, prompt: "Un primer plano en la sala de la pareja.", cast: [1], dialogue });

test("18, 30 and 60 second videos share two character references and keep scenes in order", async () => {
  for (const lengths of [[10, 8], [10, 10, 10], [10, 10, 10, 10, 10, 10]]) {
    const dir = await mkdtemp(path.join(tmpdir(), "vmv-cinema-story-"));
    const durationSeconds = lengths.reduce((sum, length) => sum + length, 0);
    const images = ["character-a", "character-b"];
    const characters = [{ voice: "A" }, { voice: "B" }];
    const events = [];
    try {
      const result = await renderCinemaStoryboard({
        dir, characters, draft: { durationSeconds, scenes: lengths.map((length, i) => scene(length, i === 0 ? [line] : [])) },
        prepareDialogue: async (s, cast, i) => { assert.equal(cast, characters); events.push(`voice ${i}`); return { duration: 2 }; },
        references: async cast => { assert.equal(cast, characters); events.push("references"); return images; },
        renderScene: async args => { assert.equal(args.images, images); assert.equal(args.characters, characters); events.push(`video ${args.index}`); return `scene-${args.index}.mp4`; },
        auditDialogue: async (clip, index) => { assert.equal(clip, "scene-0.mp4"); events.push(`audit ${index}`); return line.text; },
        assemble: async (clips, output) => { assert.equal(clips.length, lengths.length); await writeFile(output, Buffer.alloc(25000)); },
        measure: async () => durationSeconds,
        similarity: (expected, actual) => expected === actual ? 1 : 0,
      });
      assert.equal(result.duration, durationSeconds);
      assert.equal(result.review.lipSyncVerified, false);
      assert.deepEqual(events, ["voice 0", "references", "video 0", "audit 0", ...lengths.slice(1).map((_, i) => `video ${i + 1}`)]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
});

test("too-long dialogue aborts before an image call; a bad transcript aborts before assembly", async () => {
  const input = { dir: ".", characters: [], draft: { durationSeconds: 18, scenes: [scene(10, [line]), scene(8, [])] } };
  await assert.rejects(renderCinemaStoryboard({ ...input, prepareDialogue: async () => ({ duration: 11 }) }), /dialogue_exceeds_scene/);
  await assert.rejects(renderCinemaStoryboard({ ...input, prepareDialogue: async () => ({ duration: 3 }), references: async () => [], renderScene: async () => "clip", auditDialogue: async () => "bad", similarity: () => 0, assemble: assert.fail }), /dialogue_mismatch/);
});

test("reported cost, estimated cost and missing receipts remain distinct", async () => {
  const receipt = await gatewayReceipt({ providerMetadata: { gateway: { cost: "0.345612", generationId: "gen_sample" } } }, null, assert.fail);
  assert.equal(receipt.actual_microusd, 345612);
  assert.equal((await gatewayReceipt(null, { generationId: "gen_over_time" }, async () => ({ totalCost: 0 }))).actual_microusd, 0);
  assert.equal((await gatewayReceipt({}, null)).actual_microusd, null);
  const voice = audioReceipt(new Response("", { headers: { "character-cost": "50", "request-id": "sample-voice" } }), "credits", null, "0.30");
  assert.equal(voice.units, 50);
  assert.equal(voice.actual_microusd, null);
  assert.equal(voice.estimated_microusd, 15000);
  assert.equal(audioReceipt(new Response(), "audio_ms", 9000).estimated_microusd, 900);
  let writes = 0;
  await recordCinemaReceipt(async () => ++writes===2, "video-0", receipt);
  assert.equal(writes, 2);
});
