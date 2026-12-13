import { writeFile } from "node:fs/promises";
import path from "node:path";
import { audioReceipt, gatewayReceipt } from "./cinema-meter.mjs";
import { joinCinemaScenes, renderCinemaStoryboard } from "./cinema-story-render.mjs";

export async function renderStoryboardWithProviders({ claim, dir, engine, media, billing, store, fetcher }) {
  const { cinemaCast, cinemaDialogue, cinemaRequest, cinemaTranscribe, dialogueMatch, characterReferencePrompt, generateVideo, gatewayLookup, fluxImage } = engine;
  const { command, duration } = media;
  const characters = cinemaCast(claim.draft.characters);
  const key = name => `${claim.user_id}/${claim.job_id}/${claim.lease_id}/${name}`;
  const paidFetch = (stage, unit, units) => async (url, options) => {
    const expected = unit === "credits" ? "https://api.elevenlabs.io/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128" : "https://api.openai.com/v1/audio/transcriptions";
    if (url !== expected || options.method !== "POST") throw Error("unsupported_provider_call");
    await billing.permit(stage);
    let response;
    try { response = await fetcher(url, { ...options, redirect: "error" }); }
    finally { await billing.record(stage, audioReceipt(response, unit, units)); }
    return response;
  };
  const gatewayCall = async (stage, work, seconds) => {
    await billing.permit(stage, seconds);
    let result;
    let failure;
    try { result = await work(); return result; }
    catch (error) { failure = error; throw error; }
    finally { await billing.record(stage, await gatewayReceipt(result, failure, gatewayLookup, seconds ? {units:seconds,unit:"seconds"} : {units:1,unit:"images"})); }
  };

  return renderCinemaStoryboard({
    draft: claim.draft, dir, characters, measure: duration, similarity: dialogueMatch,
    prepareDialogue: async (scene, cast, index) => {
      const { audio, segments } = await cinemaDialogue({ characters: cast, dialogue: scene.dialogue }, paidFetch(`dialogue-${index}`, "credits"));
      const file = path.join(dir, `dialogue-${index}.mp3`);
      await writeFile(file, audio);
      // Validate all timing markers before paying for any images or video.
      cinemaRequest({ characters: cast, dialogue: scene.dialogue, scenePrompt: scene.prompt }, ["first", "second"], "audio", segments, scene.seconds);
      return { audio, segments, duration: await duration(file) };
    },
    references: async cast => {
      const images = [];
      for (const [index, character] of cast.entries()) {
        const stage = `reference-${index}`;
        const image = await gatewayCall(stage, () => fluxImage(characterReferencePrompt({ characters: cast }, character), 720, 1280));
        images.push(await store.put(key(`character-${index}.jpg`), image.bytes, "image/jpeg"));
      }
      return images;
    },
    renderScene: async ({ scene, characters: cast, images, voice, index }) => {
      const visible = scene.cast.map(i => `${cast[i].name} [Image ${i + 1}]`).join(" and ");
      const scenePrompt = `${scene.prompt} Only show ${visible}. Any other character remains off-camera. Keep faces, clothes, and location consistent with the supplied references and scene direction.`;
      let args;
      if (voice) {
        const audioUrl = await store.put(key(`dialogue-${index}.mp3`), voice.audio, "audio/mpeg");
        args = cinemaRequest({ characters: cast, dialogue: scene.dialogue, scenePrompt }, images, audioUrl, voice.segments, scene.seconds);
      } else {
        args = cinemaRequest({ characters: cast, dialogue: [], scenePrompt }, images, null, [], scene.seconds);
        args.prompt = `${scenePrompt} This shot has no speech. Keep natural action sound effects when appropriate.`;
        delete args.providerOptions.bytedance.referenceAudio;
      }
      args.providerOptions.bytedance.pollTimeoutMs = 240000;
      args.abortSignal = AbortSignal.timeout(255000);
      const generated = await gatewayCall(`video-${index}`, () => generateVideo(args), scene.seconds);
      const bytes = generated.videos?.[0]?.uint8Array;
      if (!bytes?.length || bytes.length > 50 * 1024 * 1024) throw Error("cinema_scene_video_invalid");
      const raw = path.join(dir, `scene-${index}-source.mp4`);
      const output = path.join(dir, `scene-${index}.mp4`);
      await writeFile(raw, bytes);
      if (Math.abs(await duration(raw) - scene.seconds) > 0.55) throw Error("cinema_scene_duration_mismatch");
      const hasAudio = (await command("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=index", "-of", "csv=p=0", raw], 15000)).trim().length > 0;
      if (voice && !hasAudio) throw Error("cinema_scene_audio_missing");
      await command("ffmpeg", ["-y", "-i", raw, ...(!hasAudio ? ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"] : []), "-map", "0:v:0", "-map", hasAudio ? "0:a:0" : "1:a:0",
        "-vf", `scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=24,tpad=stop_mode=clone:stop_duration=0.6,trim=duration=${scene.seconds},setpts=PTS-STARTPTS`,
        "-af", `loudnorm=I=-14:TP=-1.5:LRA=11,apad,atrim=duration=${scene.seconds},asetpts=PTS-STARTPTS`, "-t", String(scene.seconds),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2", output], 120000);
      return output;
    },
    auditDialogue: async (clip, index) => {
      const audio = path.join(dir, `audit-${index}.mp3`);
      await command("ffmpeg", ["-y", "-i", clip, "-vn", "-c:a", "libmp3lame", audio], 30000);
      const milliseconds = Math.round(await duration(audio) * 1000);
      return cinemaTranscribe(audio, paidFetch(`audit-${index}`, "audio_ms", milliseconds));
    },
    assemble: (clips, output) => joinCinemaScenes(dir, clips, output, command),
  });
}
