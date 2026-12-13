// Independent, same-origin publication/readout circuit. No commands, keys, raw data,
// or remote writes. Attribution is descriptive, not authentication.
export const SCHEMA='CITY-SPECTRAL-PUBLICATION-2';
export const KINDS=['GRID','TIME','RADAR','DENSITY','QGNN','ENTRAIN','EDGE','LATENT','NEURAL_LAB','RASTER','RELAY','MATRIX','SKYRMION'];
export const DECAY=[[32400,1],[12544,9],[11664,28],[19600,27],[186624,13]].flatMap(([v,n])=>Array(n).fill(1-v/99144));
const N=KINDS.length, owners=DECAY.map((_,j)=>j%N), counts=KINDS.map((_,i)=>owners.filter(j=>j===i).length);
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const bounded=x=>Math.max(-1,Math.min(1,x));
const scalar=(v,scale=1)=>{if(!finite(v))throw Error('Missing finite source observable');return Math.tanh(v/scale)};
export function encode(kind,r){
 switch(kind){
 case 'GRID': {if(r?.schema!=='CITY-LOCAL-PREDICTIVE-1')throw Error('GRID receipt');const f=r.folds?.at(-1);return scalar(f?.predictions?.candidate-f?.actual,1000);}
 case 'TIME': if(r?.schema!=='city.quantum.clock-receipt.v1')throw Error('Clock receipt');return scalar(r.readouts?.logical_purity);
 case 'RADAR': {if(r?.format!=='Grid Multimodal Radar v1')throw Error('Radar snapshot');const c=Object.values(r.counts??{});if(!c.length||c.some(v=>!finite(v)||v<0))throw Error('Radar count');return scalar(Math.log1p(c.reduce((a,b)=>a+b,0)),8);}
 case 'DENSITY':return scalar(r?.holdout_rmse_p47-r?.holdout_rmse_raw);
 case 'QGNN':return scalar(r?.expectation);
 case 'NEURAL_LAB':return scalar(r?.mse);
 case 'ENTRAIN':return scalar(r?.entrained_residual-r?.control_residual);
 case 'RASTER':if(r?.carrier!==125||r?.kernel_rank!==47)throw Error('Raster spectral receipt');return scalar(r.retained_energy_fraction);
 case 'RELAY':{if(r?.schema!=='KKP-GRID-RELAY-1.0')throw Error('RELAY snapshot');const loads=Object.values(r.isos??{}).map(v=>v.load_mw).filter(finite);if(!loads.length)throw Error('No available load');return scalar(loads.reduce((a,b)=>a+b,0),300000);}
 case 'MATRIX':{if(r?.schema!=='city.quantum.state-receipt.v1'||r.statevector?.length!==8||!r.statevector.every(v=>Array.isArray(v)&&v.length===2&&v.every(finite)))throw Error('Matrix receipt');return scalar(r.statevector[0].reduce((s,v)=>s+v*v,0));}
 case 'SKYRMION':if(r?.schema!=='CITY-FLIGHT-STATE-1.0')throw Error('Flight receipt');return scalar(r.speedMps,100);
 case 'EDGE':return scalar(r?.finalResidual);
 case 'LATENT':if(!['accepted','rejected','error','pass','fail'].includes(r?.outcome))throw Error('Compiler receipt');return r.outcome==='accepted'||r.outcome==='pass'?1:0;
 default:throw Error('Unknown publisher');
 }
}
export function valid(p){return !!p&&p.schema===SCHEMA&&KINDS.includes(p.kind)&&typeof p.id==='string'&&/^[a-zA-Z0-9-]{1,90}$/.test(p.id)&&finite(p.at)&&p.at>=0&&finite(p.value)&&Math.abs(p.value)<=1&&Object.keys(p).length===5;}
export function step(z,p){if(!valid(p)||z.length!==78||!z.every(finite))throw Error('Publication contract');const k=KINDS.indexOf(p.kind);return z.map((v,j)=>DECAY[j]*v+(owners[j]===k?p.value/Math.sqrt(counts[k]):0));}
const dot=(a,b)=>a.reduce((s,v,j)=>s+v*b[j],0);
export function createLearner(kind){
 if(!KINDS.includes(kind))throw Error('Unknown local learner');
 const k=KINDS.indexOf(kind);let z=Array(78).fill(0),zOwn=z.slice(),w=Array(79).fill(0),u=w.slice(),last=null,lastOwn=null,n=0,ownLoss=0,sharedLoss=0,seen=new Set(),received=Object.fromEntries(KINDS.map(k=>[k,0]));
 const own=x=>x.map((v,j)=>j===0||owners[j-1]===k?v:0);
 function snapshot(){return {kind,cases:n,own_mse:n?ownLoss/n:null,shared_mse:n?sharedLoss/n:null,weights_79:w.slice(),own_weights_79:u.slice(),memory_78:z.slice(),own_memory_78:zOwn.slice(),received:{...received},scope:'Prequential next local normalized observable; diagnostic only, no native model mutation.'}}
 function accept(p,local=false){
  if(!valid(p)||seen.has(p.id)||(p.kind===kind&&!local))return false;seen.add(p.id);if(seen.size>4096)seen.delete(seen.values().next().value);
  if(local&&p.kind===kind&&last){const a=bounded(dot(w,last)),b=bounded(dot(u,lastOwn)),e=p.value-a,f=p.value-b;
   sharedLoss+=e*e;ownLoss+=f*f;n++;
   const xx=last,yy=lastOwn;const ra=.1/(1+dot(xx,xx)),rb=.1/(1+dot(yy,yy));
   w=w.map((v,j)=>bounded(v+ra*e*xx[j]));u=u.map((v,j)=>bounded(v+rb*f*yy[j]));
  }
  z=step(z,p);received[p.kind]++;if(local&&p.kind===kind){zOwn=step(zOwn,p);last=[1,...z];lastOwn=own([1,...zOwn]);}return true;
 }
 return {accept,snapshot};
}
export const HISTORY_LIMIT=256;
const HISTORY_PREFIX='CITY-Q78-HISTORY-v2:';
export function createHistory(storage,limit=HISTORY_LIMIT){
 const key=p=>HISTORY_PREFIX+p.kind+':'+p.id;
 function read(){
  const rows=[];
  for(let i=0;i<storage.length;i++){const k=storage.key(i);if(!k?.startsWith(HISTORY_PREFIX))continue;
   try{const p=JSON.parse(storage.getItem(k));if(valid(p)&&key(p)===k)rows.push(p)}catch{}
  }
  return rows.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
 }
 function append(p){
  if(!valid(p))throw Error('Invalid stored publication');
  if(storage.getItem(key(p))!==null)return false;
  storage.setItem(key(p),JSON.stringify(p));
  const rows=read().filter(r=>r.kind===p.kind);
  for(const r of rows.slice(0,Math.max(0,rows.length-limit)))storage.removeItem(key(r));
  return true;
 }
 return {read,append,has:p=>storage.getItem(key(p))===JSON.stringify(p)};
}
export function replayHistory(kind,rows){const l=createLearner(kind);for(const p of rows)l.accept(p,p.kind===kind);return l;}
const instances=new Map(),lastGridTick=new Map();let channel=null,history=null,historyState='session only';
function journal(){if(history)return history;if(typeof window==='undefined')return null;
 try{history=createHistory(window.localStorage);history.read();historyState='device-local rolling history';return history}catch{historyState='storage unavailable; session only';return null}
}
function refresh(){
 const h=journal();if(!h)return false;
 try{const rows=h.read();for(const k of instances.keys())instances.set(k,replayHistory(k,rows));return true}
 catch{historyState='storage unavailable; session only';history=null;return false}
}
function bus(){if(channel)return channel;if(typeof window==='undefined')return null;
 if(typeof BroadcastChannel==='function'){
  channel=new BroadcastChannel('mathematical-city-spectral-publications-v2');
  channel.onmessage=e=>{if(!valid(e.data))return;try{if(journal()?.has(e.data)&&refresh())return}catch{};for(const l of instances.values())l.accept(e.data);};
 }
 window.addEventListener('storage',e=>{if(e.key?.startsWith(HISTORY_PREFIX))refresh()});
 return channel;
}
function get(kind){if(!instances.has(kind)){instances.set(kind,createLearner(kind));refresh()}return instances.get(kind);}
export function publish(kind,record){
 const value=encode(kind,record);const key=kind==='GRID'?record?.folds?.at(-1)?.tick:kind==='RELAY'?record?.generated_utc:null;if(['GRID','RELAY'].includes(kind)){if(typeof key!=='string')throw Error('Missing publication identity');if(lastGridTick.get(kind)===key)return null;}
 const id=key===null?crypto.randomUUID():kind.toLowerCase()+'-'+key.replace(/[^a-zA-Z0-9-]/g,'');
 const p={schema:SCHEMA,kind,id,at:Date.now(),value};get(kind);
 let saved=false;try{const h=journal();if(h){if(!h.append(p)){refresh();return null}saved=refresh();}}catch{historyState='write failed; session only';}
 if(key!==null)lastGridTick.set(kind,key);
 if(!saved)for(const [k,l] of instances.entries())l.accept(p,k===kind);
 try{bus()?.postMessage(p)}catch{}
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('city:spectral-publication',{detail:structuredClone(p)}));
 return p;
}
export function localReadout(kind){bus();return {...get(kind).snapshot(),history_status:historyState,history_limit_per_kind:HISTORY_LIMIT};}
export function proofLink(engine='lean'){if(!['lean','coq'].includes(engine))throw Error('Unknown prover');return '/latent/?proof=projector-preservation&engine='+engine;}
export function generateShellClaim(engine,c){if(!['lean','coq'].includes(engine)||![0,2,6,12,20,30,42].includes(c))throw Error('Unsupported exact shell claim');const k=((c-6)*(c-30))**2,delta=Math.abs(99144-k);if(c===6||c===30)return engine==='lean'?`theorem shell_fixed : ${k} = 0 := by decide\n`:`Theorem shell_fixed : ${k} = 0. Proof. reflexivity. Qed.\n`;return engine==='lean'?`theorem shell_bound : 17 * ${delta} ≤ 15 * 99144 := by decide\n`:`Require Import ZArith Lia.\nOpen Scope Z_scope.\nTheorem shell_bound : 17 * ${delta} <= 15 * 99144. Proof. lia. Qed.\n`;}
export function mountCircuit(root,kind){
 if(!root||root.querySelector('[data-spectral-kind="'+kind+'"]'))return;bus();get(kind);
 const section=document.createElement('details'),title=document.createElement('summary'),note=document.createElement('p'),out=document.createElement('pre'),link=document.createElement('a');
 section.dataset.spectralKind=kind;title.textContent='E₄₇ · '+kind+' complementary-memory learner';note.textContent='Same-origin open tabs exchange bounded normalized observables. Rolling device-local history restores each independent readout on return. Next-publication diagnostic; native model unchanged. No authenticated or cross-device transport.';
 link.href=proofLink();link.target='_blank';link.rel='noopener';link.textContent='LATENT · projector-preservation proof ↗';
 const render=()=>{const r=localReadout(kind);out.textContent=JSON.stringify({kind:r.kind,cases:r.cases,own_mse:r.own_mse,shared_mse:r.shared_mse,received:r.received,history:r.history_status},null,2);};
 const timer=setInterval(()=>{if(!section.isConnected){clearInterval(timer);return;}render()},1000);window.addEventListener('pagehide',()=>clearInterval(timer),{once:true});const save=document.createElement('button');save.type='button';save.textContent='Export local readout';save.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(localReadout(kind),null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='city-'+kind.toLowerCase()+'-readout.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};section.append(title,note,out,link,save);root.append(section);render();
}
