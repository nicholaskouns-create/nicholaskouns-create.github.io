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
