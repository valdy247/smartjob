import test from "node:test";
import assert from "node:assert/strict";
import {IDLE,sample} from "./vmv-engine-motion-lab.mjs";
import {sceneGeometry,render3dSvg,validate3d} from "./vmv-engine-mesh-lab.mjs";
test("3D geometry has depth, unit normals and valid orbital projection",()=>{const f=sceneGeometry(sample(IDLE,0));assert.ok(f.length>1000);assert.ok(f.some(x=>Math.abs(x.cent[2])>20));assert.ok(f.every(x=>Math.abs(Math.hypot(...x.normal)-1)<1e-8));assert.ok(validate3d(IDLE));assert.notEqual(render3dSvg(IDLE,0),render3dSvg(IDLE,1));});
