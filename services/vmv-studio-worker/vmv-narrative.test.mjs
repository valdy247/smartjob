import test from "node:test";
import assert from "node:assert/strict";
import {compile,ACTIONS} from "./vmv-narrative-contract.mjs";
import {narrativeFrame} from "./vmv-narrative-renderer.mjs";
const sequence=["cut","sweep","bag","dispose","collect","transport","unload","compact","decay","reuse"];
const fixture={title:"Test only",scenes:sequence.map(action=>({action,location:ACTIONS[action].locations[0],body:"slim",color:"blue",camera:"wide",narration:"Este texto sirve solamente para comprobar que funciona el contrato de animación."}))};
test("material sequence is validated and illegal jumps fail",()=>{const p=compile(fixture);assert.equal(p.scenes.at(-1).to,"alternative");assert.throws(()=>compile({...fixture,scenes:fixture.scenes.filter(s=>s.action!=="bag")}));assert.throws(()=>compile({...fixture,scenes:fixture.scenes.map(s=>({...s,color:"bad"}))}));});
test("all actions render across sampled time, bodies and supported locations",()=>{
 for(const s of compile(fixture).scenes)for(const body of ["slim","robust","child"])for(const location of ACTIONS[s.action].locations)for(let i=0;i<=240;i++){
 const svg=narrativeFrame({...s,body,location},i/240,"Una frase de prueba");assert.match(svg,/<svg/);assert.doesNotMatch(svg,/NaN|Infinity|undefined/);
 }
});
