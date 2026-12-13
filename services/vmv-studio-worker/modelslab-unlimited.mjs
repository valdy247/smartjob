// Private ModelsLab transport. Not wired to a live queue; explicit opt-in required.
const BASE = "https://modelslab.com/api/v7/video-fusion";
const MODELS = Object.freeze(["h3-minimax-t2v", "ltx-2.3", "wan2.2"]);
export const unlimitedTextVideoModels = MODELS;
function validateId(id) {
  const value = String(id ?? "");
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(value)) throw new Error("Invalid ModelsLab request ID");
  return value;
}
function readResult(data) {
  if (!data || typeof data !== "object") throw new Error("Invalid ModelsLab response");
  const status = String(data.status ?? "").toLowerCase();
  if (["error","failed","failure","cancelled","canceled"].includes(status)) throw new Error("ModelsLab generation failed; inspect provider dashboard before resubmitting");
  const output = Array.isArray(data.output) ? data.output.filter(s => typeof s === "string" && s.startsWith("https://")) : [];
  if (status === "success" && output.length) return {state:"ready",providerRequestId:validateId(data.id),videoUrl:output[0]};
  if (["processing","queued","pending","success"].includes(status) && data.id != null) return {state:"processing",providerRequestId:validateId(data.id)};
  throw new Error("Unknown ModelsLab result; do not resubmit automatically");
}
export function createModelsLabTransport({apiKey, enabled=false, fetchImpl=globalThis.fetch}={}) {
  async function post(path, payload) {
    if (enabled !== true || typeof apiKey !== "string" || !apiKey.trim()) throw new Error("ModelsLab private transport disabled or missing key");
    let response;
    try {
      response = await fetchImpl(BASE+path,{method:"POST",headers:{"Content-Type":"application/json",key:apiKey},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(30000)});
    } catch {
      throw new Error("ModelsLab request outcome uncertain; do not retry submission automatically");
    }
    if (!response.ok) throw new Error("ModelsLab HTTP "+response.status+"; inspect provider dashboard");
    return readResult(await response.json());
  }
  return Object.freeze({
    async submit({modelId,prompt,duration,aspectRatio="9:16",approved=false}={}) {
      if (approved !== true) throw new Error("Explicit owner approval required");
      if (!MODELS.includes(modelId)) throw new Error("Model not allowlisted for Unlimited");
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length>4000) throw new Error("Invalid prompt");
      if (!["9:16","16:9","1:1"].includes(aspectRatio)) throw new Error("Invalid aspect ratio");
      if (duration !== undefined && (!Number.isInteger(duration)||duration<1||duration>15)) throw new Error("Invalid duration");
      const payload={model_id:modelId,prompt:prompt.trim(),aspect_ratio:aspectRatio};
      if(duration!==undefined) payload.duration=duration;
      // Never forward arbitrary fields, alternate model IDs, URLs or retry/fallback directives.
      return post("/text-to-video",payload);
    },
    async poll(providerRequestId){return post("/fetch/"+validateId(providerRequestId),{});}
  });
}
