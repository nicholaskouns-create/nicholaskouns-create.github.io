import assert from "node:assert/strict";
import Core from "../aetheris/core.js";
import {NodeClock} from "../quantum-clock/engine/sim.js";
import * as M from "./core.mjs";
for(const move of M.MOVES){
 assert.equal(new Set(M.permutation(move)).size,125);
 assert.ok(M.compose([move,move,move,move]).every((v,i)=>v===i));
 assert.ok(M.compose([move,move+"'"]).every((v,i)=>v===i));
}
const a=M.snapshot(Core,0,40),b=M.snapshot(Core,0,41);
assert.equal(a.digest,M.snapshot(Core,0,40).digest);
assert.notEqual(a.digest,b.digest);
assert.notEqual(a.digest,M.snapshot(Core,1,40).digest);
const g=M.geometry(Core,a.fold,["R","U","F","M","S","E"]);
assert.equal(g.rank,47);assert.equal(g.recoveryResidual,0);
assert.ok(g.projectorResidual<1e-9&&g.intertwiningResidual<1e-9);
const clock=M.clockWitness(new NodeClock({eta:0,clock:"matched",omega:Math.PI/4,velocity:[0,0,0]}),40);
assert.ok(clock.phaseError<1e-8);
const secret=M.hex(crypto.getRandomValues(new Uint8Array(32)));
const wrong=M.hex(crypto.getRandomValues(new Uint8Array(32)));
const message="Σ → Γ → Λ · Chronos";
const s=await M.seal(secret,a,message);
assert.equal((await M.open(Core,secret,s.packet)).message,message);
assert.deepEqual((await M.open(Core,secret,s.packet)).moves,s.moves);
await assert.rejects(()=>M.open(Core,wrong,s.packet));
const bad=structuredClone(s.packet);bad.header.tick=41;await assert.rejects(()=>M.open(Core,secret,bad));
const tampered=structuredClone(s.packet);tampered.ciphertext=(tampered.ciphertext[0]==="0"?"1":"0")+tampered.ciphertext.slice(1);await assert.rejects(()=>M.open(Core,secret,tampered));
const other=await M.seal(secret,b,message);assert.notEqual(other.packet.ciphertext,s.packet.ciphertext);
console.log("PASS · 45 move checks, wave replay, epoch separation, moving E47, actual matched clock, AEAD recovery, wrong secret/tick and tamper rejection.");
