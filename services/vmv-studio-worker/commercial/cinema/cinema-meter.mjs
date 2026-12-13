const idPattern = /^[A-Za-z0-9:_-]{1,160}$/;
const requestId = value => typeof value === "string" && idPattern.test(value) ? value : null;

function amountMicrousd(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.\d+)?$/.test(value))) return null;
  const usd = Number(value);
  return Number.isFinite(usd) && usd >= 0 && usd <= 10000 ? Math.round(usd * 1_000_000) : null;
}

export async function gatewayReceipt(result, error, lookup, usage = {}) {
  const meta = result?.providerMetadata?.gateway;
  const headers = result?.responses?.at(-1)?.headers ?? result?.response?.headers;
  const generationId = requestId(meta?.generationId ?? headers?.["ai-generation-id"] ?? headers?.["x-ai-generation-id"] ?? error?.generationId);
  let actual = amountMicrousd(meta?.cost);
  if (actual === null && generationId?.startsWith("gen_") && lookup) {
    try { actual = amountMicrousd((await lookup(generationId))?.totalCost); } catch { /* The admin can reconcile the recorded generation ID. */ }
  }
  return { outcome: error ? "unknown" : "succeeded", request_id: generationId, actual_microusd: actual, estimated_microusd: null, units: usage.units ?? null, unit: usage.unit ?? null };
}

export function audioReceipt(response, unit, units = null, voiceUsdPerThousand = process.env.VMV_CINEMA_VOICE_USD_PER_1000_CREDITS) {
  const header = response?.headers?.get("character-cost");
  const credits = header && /^\d+$/.test(header) && Number(header) <= 1_000_000 ? Number(header) : null;
  const measured = unit === "credits" ? credits : units;
  const voiceRate = amountMicrousd(voiceUsdPerThousand);
  const estimate = !response?.ok || measured === null ? null : unit === "audio_ms" ? Math.round(measured * 6000 / 60000) : voiceRate === null ? null : Math.round(measured * voiceRate / 1000);
  return {
    outcome: !response ? "unknown" : response.ok ? "succeeded" : "failed",
    request_id: requestId(response?.headers?.get("request-id") ?? response?.headers?.get("x-request-id")),
    actual_microusd: null,
    estimated_microusd: estimate !== null && estimate <= 10000000000 ? estimate : null,
    units: measured,
    unit,
  };
}

export async function recordCinemaReceipt(write, stage, receipt) {
  // Replay only this idempotent ledger write, never the provider operation.
  for (let attempt = 0; attempt < 2; attempt++) {
    try { if (await write(stage, receipt)) return; } catch { /* Leave the reservation visible if both writes fail. */ }
  }
}
