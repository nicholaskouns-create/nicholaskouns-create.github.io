'use strict';
const createPocketEngine=function pocketEngine(){
 const dims=[1,9,25,28,27,22,13],c=[0,2,6,12,20,30,42],k=c.map(x=>(x-6)*(x-30)),lambda=k.map(x=>x*x),g=lambda.map(x=>1-x/99144),sector=dims.flatMap((d,j)=>Array(d).fill(j)),P=sector.map(j=>j===2||j===5?1:0),Q=P.map(x=>1-x),pidx=P.flatMap((x,i)=>x?[i]:[]),qidx=Q.flatMap((x,i)=>x?[i]:[]);
 const rng=seed=>{let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296}};
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>Math.sqrt(dot(a,a)),sub=(a,b)=>a.map((x,i)=>x-b[i]),clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),sig=x=>1/(1+Math.exp(-clamp(x,-40,40))),mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 function contract(x,n){return x.map((v,i)=>v*g[sector[i]]**n)}
 // seeded paired observations of one invariant vector, no access to target during reconstruction
 function washing(seed=47,noise=1,n=20,protectedNoise=0){
  const r=rng(seed),target=P.map(p=>p*(2*r()-1)),noiseVec=()=>P.map(p=>(2*r()-1)*noise*(p?protectedNoise:1));
  const na=noiseVec(),nb=noiseVec(),a=target.map((x,i)=>x+na[i]),b=target.map((x,i)=>x+nb[i]),both=a.map((x,i)=>(x+b[i])/2),out=contract(both,n);
  const metrics=v=>({error:norm(sub(v,target)),protectedError:norm(sub(v,target).map((x,i)=>x*P[i])),leakage:norm(v.map((x,i)=>x*Q[i]))});
  return {target,a,b,both,out,metrics:[metrics(a),metrics(both),metrics(out)],history:Array.from({length:n+1},(_,i)=>metrics(contract(both,i)).error)};
 }
 // Same linear associative learner and examples; only the new-phase update mask differs.
 function memory(seed=47,steps=120,interference=.8){
  const r=rng(seed),old=Array.from({length:12},(_,i)=>({x:P.map((_,j)=>j===pidx[i]?1:0),y:r()<.5?-1:1})),newer=old.map((o,i)=>({x:o.x.map((x,j)=>x*interference+(j===qidx[i]?1:0)),y:-o.y}));
  const update=(w,d,mask)=>{const e=dot(w,d.x)-d.y;for(let j=0;j<125;j++)w[j]-=.16*e*d.x[j]*mask[j]};
  let init=Array(125).fill(0);for(let t=0;t<240;t++)update(init,old[t%12],P.map(()=>1));const a=init.slice(),b=init.slice(),history=[];
  const rmse=(w,data)=>Math.sqrt(mean(data.map(d=>(dot(w,d.x)-d.y)**2)));
  for(let t=0;t<steps;t++){const d=newer[t%12];update(a,d,P.map(()=>1));update(b,d,Q);if(t%6===0||t===steps-1)history.push([t+1,rmse(a,old),rmse(b,old),rmse(a,newer),rmse(b,newer)])}
  return {oldBefore:rmse(init,old),ordinary:{old:rmse(a,old),new:rmse(a,newer)},protected:{old:rmse(b,old),new:rmse(b,newer)},history,ordinaryWeights:a,protectedWeights:b};
 }
 // Evolve five reciprocal-root stage choices. A known exact solution exists, but the search starts random.
 function darwin(seed=47,generations=100,degree=5){
  const r=rng(seed),roots=[11664,12544,19600,32400,186624],pool=[...roots,99144,24000,48000,120000],cost=a=>Math.max(...roots.map(l=>Math.abs(a.reduce((p,j)=>p*(1-l/pool[j]),1)))),random=()=>Array.from({length:degree},()=>Math.floor(r()*pool.length));let pop=Array.from({length:24},random),history=[],first=null,best;
  for(let t=0;t<=generations;t++){pop.sort((a,b)=>cost(a)-cost(b));best=pop[0];const v=cost(best);history.push(v);if(v===0&&first===null)first=t;if(t===generations)break;const parents=pop.slice(0,6);pop=parents.concat(Array.from({length:18},()=>{const a=parents[Math.floor(r()*parents.length)].slice();a[Math.floor(r()*degree)]=Math.floor(r()*pool.length);return a}))}
  const stages=best.map(j=>pool[j]);let peak=1;for(let t=1;t<=stages.length;t++)peak=Math.max(peak,...roots.map(l=>Math.abs(stages.slice(0,t).reduce((p,x)=>p*(1-l/x),1))));
  return {stages,residual:cost(best),history,first,peak,baseline:(15/17)**degree,exactReference:degree===5?0:null};
 }
 // Single-head attention model: train Q and K embeddings plus value and readout weights.
 // Input examples are shuffled key/bit pairs; query asks for one key. Same synthetic data/initialization.
 function glass(seed=47,steps=600,noise=1,cycles=12){
  const r=rng(seed),make=rand=>{const ids=[0,1,2,3];for(let i=3;i>0;i--){const j=Math.floor(rand()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}const bits=ids.map(()=>rand()<.5?-1:1),q=Math.floor(rand()*4),y=(bits[ids.indexOf(q)]+1)/2;return{ids,bits,q,y,z:(rand()*2-1)*noise}};
  const train=Array.from({length:steps},()=>make(r)),rh=rng(seed^0x532467),hold=Array.from({length:256},()=>make(rh)),ri=rng(seed^31337),init={Q:Array.from({length:4},()=>Array.from({length:4},()=>ri()*.6-.3)),K:Array.from({length:4},()=>Array.from({length:4},()=>ri()*.6-.3)),v:.8,w:1,b:0};
  const decay=(15/17)**cycles;
  function forward(m,d,f){const q=m.Q[d.q],s=d.ids.map(id=>dot(q,m.K[id])/2),mx=Math.max(...s),a=s.map(x=>Math.exp(x-mx)),sum=a.reduce((x,y)=>x+y,0),att=a.map(x=>x/sum),u=dot(att,d.bits),latent=m.v*u,logit=m.w*(latent+f*d.z)+m.b;return{att,u,latent,prob:sig(logit)}}
  function learn(f){const m=JSON.parse(JSON.stringify(init)),history=[];const evalSet=()=>{const ys=hold.map(d=>{const a=forward(m,d,f).prob;return{right:Number((a>=.5)===Boolean(d.y)),loss:-(d.y*Math.log(Math.max(a,1e-15))+(1-d.y)*Math.log(Math.max(1-a,1e-15)))}});return{accuracy:mean(ys.map(x=>x.right)),loss:mean(ys.map(x=>x.loss))}};
   history.push({step:0,...evalSet()});for(let t=0;t<steps;t++){const d=train[t],o=forward(m,d,f),e=o.prob-d.y,lr=.045,oldw=m.w,oldv=m.v,q=m.Q[d.q].slice(),dq=Array(4).fill(0);
    for(let j=0;j<4;j++){const id=d.ids[j],ds=e*oldw*oldv*o.att[j]*(d.bits[j]-o.u)/2;for(let z=0;z<4;z++){dq[z]+=ds*m.K[id][z];m.K[id][z]-=lr*ds*q[z]}}
    for(let z=0;z<4;z++)m.Q[d.q][z]-=lr*dq[z];m.w-=lr*e*(o.latent+f*d.z);m.v-=lr*e*oldw*o.u;m.b-=lr*e;
    if((t+1)%Math.max(1,Math.floor(steps/20))===0||t===steps-1)history.push({step:t+1,...evalSet()});
   }return{...evalSet(),history,weights:m,attention:forward(m,hold[0],f).att}}
  return {ordinary:learn(1),spectral:learn(decay),decay,example:hold[0],train:steps,test:hold.length};
 }
 // Exact finite differences over integers. Fit on prefix, check held-out final term.
 function mathematician(input){
  const a=input.trim().split(/[\s,;]+/).filter(Boolean);if(a.length<4||a.length>16||a.some(x=>!/^[-+]?\d{1,12}$/.test(x)))throw Error('Enter 4–16 integer terms, up to 12 digits each.');
  const all=a.map(BigInt),train=all.slice(0,-1);let row=train.slice(),first=[],table=[];
  while(row.length){table.push(row.map(String));first.push(row[0]);if(row.every(x=>x===row[0]))break;row=row.slice(1).map((x,i)=>x-row[i])}
  const predict=n=>{let s=0n,b=1n;for(let j=0;j<first.length;j++){if(j>0)b=b*BigInt(n-j+1)/BigInt(j);s+=b*first[j]}return s};
  const held=predict(train.length);return {degree:first.length-1,coefficients:first.map(String),table,held:String(all.at(-1)),predicted:String(held),pass:held===all.at(-1),next:String(predict(all.length)),identity:first.map((x,i)=>String(x)+' binom(n,'+i+')').join(' + ')};
 }
 // Binary Markov sequence, forward filter and exact backward smoothing; controlled score-channel perturbation.
 function oracle(seed=47,count=256,flip=.2,noise=.7,cycles=12){
  const r=rng(seed),stay=.85,T=(a,b)=>a===b?stay:1-stay,em=(o,s)=>o===s?1-flip:flip,normalize=a=>{const z=a[0]+a[1];return a.map(x=>x/z)},records=[];
  for(let n=0;n<count;n++){let x=[r()<.5?0:1];for(let i=1;i<9;i++)x.push(r()<stay?x[i-1]:1-x[i-1]);const o=x.map(y=>r()<flip?1-y:y);o[4]=null;let f=[.5,.5];for(let i=0;i<=4;i++){if(i>0)f=[f[0]*stay+f[1]*(1-stay),f[1]*stay+f[0]*(1-stay)];if(o[i]!==null)f=normalize(f.map((z,s)=>z*em(o[i],s)))}
   let b=[1,1];for(let i=8;i>4;i--)b=normalize([0,1].map(s=>b.reduce((z,v,j)=>z+T(s,j)*em(o[i],j)*v,0)));const smooth=normalize(f.map((v,i)=>v*b[i])),z=(2*r()-1)*noise,clip=p=>clamp(p,0,1),pred=[clip(f[1]+z),clip(smooth[1]+z),clip(smooth[1]+z*(15/17)**cycles)];records.push({truth:x[4],obs:o,hidden:x,pred,clean:smooth[1]})}
  return {metrics:[0,1,2].map(i=>({accuracy:mean(records.map(d=>Number((d.pred[i]>=.5)===Boolean(d.truth)))),brier:mean(records.map(d=>(d.pred[i]-d.truth)**2))})),example:records[0],count};
 }
 return {dims,c,k,lambda,g,sector,P,Q,contract,washing,memory,darwin,glass,mathematician,oracle,norm};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createPocketEngine;else window.PocketEngine=createPocketEngine();
