import test from "node:test";
import assert from "node:assert/strict";
import { createCinemaOwnerWidget, ownerWidgetKeyValid, ownerWidgetLink } from "./cinema-owner-widget.mjs";
import { safeVideoUrl } from "./progress-state.mjs";

const secret = "x".repeat(64);
const id = "0ab2d2e3-12c5-45fa-abc1-98ccb0c675ec";
const foreign = "0ab2d2e3-12c5-45fa-abc1-98ccb0c675ea";

test("commercial widget links are scoped to the pilot UUID and expire after 15 minutes", () => {
  const link = ownerWidgetLink(id, secret, 1900);
  const key = new URL(link).searchParams.get("key");
  assert.equal(safeVideoUrl({ id, videoUrl: link }), link);
  assert.equal(ownerWidgetKeyValid(id, key, secret, 1000), true);
  assert.equal(ownerWidgetKeyValid(id, key, secret, 1900), false);
  assert.equal(ownerWidgetKeyValid(foreign, key, secret, 1000), false);
});

test("only the configured finished pilot gets an inline player URL", async () => {
  const widget = createCinemaOwnerWidget({ config: () => ({ VMV_WORKER_TOKEN: secret, VMV_CINEMA_OWNER_WIDGET_JOB_ID: id }), now: () => 1000,
    broker: async (action, args) => { assert.equal(action, "cinema_owner_widget"); assert.equal(args.job_id, id); return { id, state: "ready", duration: 18 }; },
  });
  assert.equal(await widget.status(foreign, true), null);
  assert.equal((await widget.status(id, false)).videoUrl, undefined);
  const finished = await widget.status(id, true);
  assert.equal(finished.inlinePreview, true);
  assert.ok(finished.videoUrl);
  assert.equal(await widget.download(foreign, "unused", null, assert.fail), false);
});
