import { createHmac, timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const workerRoot = "https://smartjob-sfv5.onrender.com";
const storageRoot = "https://zlcvigvvluvxdwmofmnw.supabase.co";

export function ownerWidgetLink(id, secret, expiresAt) {
  const stamp = expiresAt.toString(16).padStart(8, "0");
  const digest = createHmac("sha256", secret).update(`vmv-owner-widget:${id}:${stamp}`).digest("hex");
  const chunks = (stamp + digest.slice(0, 56)).match(/.{32}/g);
  const key = chunks.map(chunk => chunk.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5")).join("");
  return `${workerRoot}/viral/jobs/${id}/video?key=${key}`;
}

export function ownerWidgetKeyValid(id, key, secret, now) {
  if (typeof key !== "string" || !/^[a-f0-9-]{72}$/.test(key)) return false;
  if (!/^[a-f0-9]{8}-/.test(key)) return false;
  const expiresAt = Number.parseInt(key.slice(0, 8), 16);
  if (expiresAt <= now || expiresAt > now + 900) return false;
  const expected = new URL(ownerWidgetLink(id, secret, expiresAt)).searchParams.get("key");
  return timingSafeEqual(Buffer.from(key), Buffer.from(expected));
}

export function createCinemaOwnerWidget({ broker, config = () => process.env, now = () => Math.floor(Date.now() / 1000), fetcher = fetch }) {
  const enabled = (id, env) => uuid.test(id ?? "") && id === env.VMV_CINEMA_OWNER_WIDGET_JOB_ID && /^[A-Za-z0-9_-]{43,128}$/.test(env.VMV_WORKER_TOKEN ?? "");
  return {
    async status(id, withFile) {
      const env = config();
      if (!enabled(id, env)) return null;
      const job = await broker("cinema_owner_widget", { job_id: id });
      if (job?.id !== id || !["queued", "working", "ready", "failed"].includes(job.state)) throw Error("Estado del piloto no disponible.");
      if (withFile && job.state === "ready") return { ...job, videoUrl: ownerWidgetLink(id, env.VMV_WORKER_TOKEN, now() + 900), inlinePreview: true };
      return job;
    },
    async download(id, key, range, res) {
      const env = config();
      if (!enabled(id, env) || !ownerWidgetKeyValid(id, key, env.VMV_WORKER_TOKEN, now())) return false;
      const result = await broker("cinema_owner_download", { job_id: id });
      const url = new URL(result?.url ?? "");
      const pieces = url.pathname.split("/");
      if (url.origin !== storageRoot || pieces.slice(0, 5).join("/") !== "/storage/v1/object/sign" || pieces.length !== 9 || pieces[5] !== "vmv-customer-videos" || !uuid.test(pieces[6]) || pieces[7] !== id || !pieces[8].endsWith(".mp4") || !uuid.test(pieces[8].slice(0, -4)) || url.username || url.password || url.hash || !url.searchParams.get("token") || [...url.searchParams.keys()].join() !== "token") throw Error("Invalid pilot media signature");
      const response = await fetcher(url, { redirect: "error", headers: typeof range === "string" && /^bytes=(\d+-\d*|-\d+)$/.test(range) ? { Range: range } : {}, signal: AbortSignal.timeout(90000) });
      if (![200, 206].includes(response.status) || !response.body) throw Error("Pilot MP4 unavailable");
      const headers = { "Content-Type": "video/mp4", "Content-Disposition": `inline; filename="vmv-cinema-${id}.mp4"`, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
      for (const name of ["content-length", "content-range", "accept-ranges"]) {
        const value = response.headers.get(name);
        if (value) headers[name] = value;
      }
      res.writeHead(response.status, headers);
      await pipeline(Readable.fromWeb(response.body), res);
      return true;
    },
  };
}
