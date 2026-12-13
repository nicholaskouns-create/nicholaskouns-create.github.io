import assert from 'node:assert/strict';
import {KINDS,DECAY,SCHEMA,step,valid,createLearner,encode,proofLink,generateShellClaim} from './circuit.mjs';
assert.equal(DECAY.length,78);assert.ok(Math.abs(Math.max(...DECAY.map(Math.abs))-15/17)<1e-14);
assert.equal(proofLink('coq'),'/latent/?proof=projector-preservation&engine=coq');
assert.throws(()=>proofLink('other'));assert.throws(()=>encode('GRID',{}));
let z=Array(78).fill(0);const learners=KINDS.map(createLearner);
for(let i=0;i<250;i++){const p={schema:SCHEMA,kind:KINDS[i%KINDS.length],id:'case-'+i,at:i,value:Math.sin(i/9)};
 assert.ok(valid(p));z=step(z,p);for(const [j,l] of learners.entries()){assert.equal(l.accept(p,KINDS[j]===p.kind),true);assert.equal(l.accept(p,KINDS[j]===p.kind),false);}}
for(const l of learners){const r=l.snapshot();assert.ok(r.cases>=18);assert.ok(Number.isFinite(r.shared_mse));assert.ok(r.memory_78.every(Number.isFinite));}
assert.equal(valid({schema:SCHEMA,kind:'GRID',id:'x',at:0,value:1,command:'run'}),false);
console.log('250 publication events; thirteen independent readouts; malformed and duplicate packets rejected.');

assert.equal(createLearner('GRID').accept({schema:SCHEMA,kind:'GRID',id:'external-grid',at:1,value:0.5}),false);

for(const c of [0,2,6,12,20,30,42])for(const engine of ['lean','coq'])assert.ok(generateShellClaim(engine,c).includes('Theorem')||generateShellClaim(engine,c).includes('theorem'));
assert.throws(()=>generateShellClaim('lean',7));

const fixtures={
 GRID:{schema:'CITY-LOCAL-PREDICTIVE-1',folds:[{actual:20000,predictions:{candidate:20100},tick:'a'}]},
 TIME:{schema:'city.quantum.clock-receipt.v1',readouts:{logical_purity:.9}},
 RADAR:{format:'Grid Multimodal Radar v1',counts:{quakes:3}},
 DENSITY:{holdout_rmse_p47:.3,holdout_rmse_raw:.2},
 QGNN:{expectation:.4},ENTRAIN:{entrained_residual:.2,control_residual:.5},
 EDGE:{finalResidual:1e-12},LATENT:{outcome:'accepted'},NEURAL_LAB:{mse:.1},
 RASTER:{carrier:125,kernel_rank:47,retained_energy_fraction:.4},
 RELAY:{schema:'KKP-GRID-RELAY-1.0',isos:{a:{load_mw:10},b:{load_mw:null}}},
 MATRIX:{schema:'city.quantum.state-receipt.v1',statevector:[[1,0],...Array.from({length:7},()=>[0,0])]},
 SKYRMION:{schema:'CITY-FLIGHT-STATE-1.0',speedMps:100}
};
for(const k of KINDS){assert.ok(Number.isFinite(encode(k,fixtures[k])),k);assert.throws(()=>encode(k,{}),k);}
const control=createLearner('GRID'),mixed=createLearner('GRID');
for(let i=0;i<50;i++){
 const p={schema:SCHEMA,kind:'GRID',id:'g-'+i,at:3*i,value:Math.sin(i)};
 control.accept(p,true);mixed.accept(p,true);
 for(let j=0;j<2;j++)mixed.accept({schema:SCHEMA,kind:'TIME',id:'t-'+i+'-'+j,at:3*i+j+1,value:.8});
}
assert.deepEqual(control.snapshot().own_memory_78,mixed.snapshot().own_memory_78);
assert.deepEqual(control.snapshot().own_weights_79,mixed.snapshot().own_weights_79);
assert.equal(control.snapshot().own_mse,mixed.snapshot().own_mse);
assert.equal(mixed.snapshot().received.TIME,100);
console.log('13 encoder contracts, duplicate rejection and event-rate-independent own-memory control passed');

const {createHistory,replayHistory}=await import('./circuit.mjs');
const mem=new Map(),store={get length(){return mem.size},key:i=>[...mem.keys()][i]??null,getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
const h=createHistory(store,4);
for(let i=0;i<10;i++){const p={schema:SCHEMA,kind:i%2?'TIME':'GRID',id:'persist-'+i,at:i,value:Math.sin(i)};assert.equal(h.append(p),true);assert.equal(h.append(p),false);}
assert.equal(h.read().length,8);
const restored=createHistory(store,4);
assert.deepEqual(replayHistory('GRID',restored.read()).snapshot(),replayHistory('GRID',h.read()).snapshot());
assert.equal(replayHistory('GRID',restored.read()).snapshot().cases,3);
console.log('Persistent unique-event journal, per-source retention, deduplication and deterministic learner restoration passed.');
