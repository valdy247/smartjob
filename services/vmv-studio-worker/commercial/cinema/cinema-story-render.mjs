import { stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { normalizeCinemaStoryboard } from "./cinema-storyboard.mjs";

export async function renderCinemaStoryboard({ draft, dir, characters, references, prepareDialogue, renderScene, auditDialogue, assemble, measure, similarity }) {
  const spec = normalizeCinemaStoryboard(draft.scenes);
  if (!spec || spec.durationSeconds !== draft.durationSeconds) throw Error("invalid_cinema_storyboard");
  const prepared = [];
  for (const [index, scene] of spec.scenes.entries()) {
    const voice = scene.dialogue.length ? await prepareDialogue(scene, characters, index) : null;
    if (voice && (!Number.isFinite(voice.duration) || voice.duration < 0.2 || voice.duration > scene.seconds - 0.25)) throw Error("cinema_dialogue_exceeds_scene");
    prepared.push(voice);
  }

  const images = await references(characters);
  const clips = [];
  for (const [index, scene] of spec.scenes.entries()) {
    const expected = scene.dialogue.map(line => line.text).join(" ");
    const clip = await renderScene({ scene, characters, images, voice: prepared[index], index });
    if (expected) {
      const actual = await auditDialogue(clip, index);
      if (similarity(expected, actual) < 0.85) throw Error("cinema_scene_dialogue_mismatch");
    }
    clips.push(clip);
  }
  const video = path.join(dir, "directed.mp4");
  await assemble(clips, video);
  const duration = await measure(video);
  const { size: bytes } = await stat(video);
  if (Math.abs(duration - spec.durationSeconds) > 0.25 || bytes < 25000 || bytes > 50 * 1024 * 1024) throw Error("cinema_storyboard_media_invalid");
  return { video, bytes, duration, review: { dialoguePass: true, lipSyncVerified: false, characterContinuityVerified: false, requiresHumanReview: true } };
}

export async function joinCinemaScenes(dir, clips, video, command) {
  const list = path.join(dir, "scenes.txt");
  // All paths were generated in this directory. Use relative names for the concat demuxer.
  const names = clips.map(clip => path.basename(clip));
  if (names.some((name, index) => name !== `scene-${index}.mp4`)) throw Error("invalid_cinema_scene_path");
  await writeFile(list, names.map(name => `file '${name}'`).join("\n") + "\n");
  await command("ffmpeg", ["-y", "-f", "concat", "-safe", "1", "-i", path.basename(list), "-map", "0:v:0", "-map", "0:a:0", "-c", "copy", "-movflags", "+faststart", video], 45000, dir);
  await command("ffmpeg", ["-v", "error", "-xerror", "-i", video, "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"], 90000);
}
