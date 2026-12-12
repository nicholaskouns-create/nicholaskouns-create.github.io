// Museum exhibits share the City Time carrier; no third-party dependencies.
const $=id=>document.getElementById(id),N=125,D=47,TAU=2*Math.PI;
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
let B=null,car=null,packet=null,measurements=null,pivots=null,M=null,originalNorm=null;
const vec=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const norm=a=>Math.sqrt(dot(a,a));
const encode=x=>B.map(r=>dot(r,x));
const decode=y=>vec(D,j=>B.reduce((s,r,i)=>s+r[j]*y[i],0));
const project=y=>encode(decode(y));
const rng=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return 2*a[0]/4294967295-1};
const randomVec=n=>vec(n,()=>rng());
const baseField=vec(N,i=>Math.sin(i*.72)+.65*Math.cos(i*.23));
let messageField=baseField.slice(),sculptureField=baseField.slice(),mask=null;
function field(canvas,values,angle,visible=null){
 const c=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
 c.clearRect(0,0,w,h);
 const max=Math.max(1e-12,...values.map(Math.abs)),s=Math.min(w,h)/8.7;
 const pts=values.map((v,i)=>{const x=Math.floor(i/25)-2,y=Math.floor(i/5)%5-2,z=i%5-2;
 const X=x*Math.cos(angle)-z*Math.sin(angle),Z=x*Math.sin(angle)+z*Math.cos(angle),Y=y*.90-Z*.36;
 return {i,v,X,Y,Z}});
 pts.sort((a,b)=>a.Z-b.Z);
 c.save();c.translate(w/2,h/2);
 for(const {i,v,X,Y,Z} of pts){if(visible&&!visible.has(i))continue;
 const power=Math.min(1,Math.abs(v)/max),r=2.5+7*power+Z*.35;
 c.globalAlpha=.21+.75*power;c.fillStyle=v>=0?"#9de7d9":"#d6b78b";c.shadowBlur=power*14;c.shadowColor=c.fillStyle;c.beginPath();c.arc(X*s,Y*s,Math.max(1,r),0,TAU);c.fill()}
 c.restore();
}
let disturbances=0,clockApi=null,linearState=null,matchedState=null,linearPhase=0,matchedPhase=0,linearRetention=1,matchedRetention=1;
function clock(canvas,phase,gold){
 const c=canvas.getContext("2d"),w=canvas.width,r=w*.42;c.clearRect(0,0,w,w);c.save();c.translate(w/2,w/2);
 c.strokeStyle="#304542";c.lineWidth=1.5;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
 for(let i=0;i<12;i++){let a=i*TAU/12;c.beginPath();c.moveTo(Math.sin(a)*r*.82,-Math.cos(a)*r*.82);c.lineTo(Math.sin(a)*r*.94,-Math.cos(a)*r*.94);c.stroke()}
 c.strokeStyle=gold?"#d6b78b":"#9de7d9";c.shadowColor=c.strokeStyle;c.shadowBlur=12;c.lineWidth=3;c.lineCap="round";c.beginPath();c.moveTo(0,0);c.lineTo(Math.sin(phase)*r*.72,-Math.cos(phase)*r*.72);c.stroke();c.fillStyle=c.strokeStyle;c.beginPath();c.arc(0,0,5,0,TAU);c.fill();c.restore();
}
function paint(t){let a=reduced?.65:t*.00028;
 field($("portal"),baseField,a);field($("message-field"),messageField,a);field($("sculpture-field"),sculptureField,a,mask);
 clock($("normal-clock"),linearPhase,true);
 clock($("protected-clock"),matchedPhase,false);
 if(!reduced)requestAnimationFrame(paint);
}
requestAnimationFrame(paint);
const repaint=()=>{if(reduced)paint(performance.now())};
$("shake").onclick=()=>{
 if(!clockApi)return;
 const {reduced,liouvillian,applySuper,readout,cexpm,cscale}=clockApi;
 const params={omega:TAU/8,c:1.6,gamma:1.2};
 const advance=(state,clockName)=>{const {H,R}=reduced({...params,clock:clockName});return applySuper(cexpm(cscale(liouvillian(H,[R]),2)),state)};
 linearState=advance(linearState,"linear");matchedState=advance(matchedState,"matched");disturbances++;
 const l=readout(linearState),m=readout(matchedState);
 linearPhase=Math.atan2(l.coherence[1],l.coherence[0]);matchedPhase=Math.atan2(m.coherence[1],m.coherence[0]);
 linearRetention=Math.hypot(...l.coherence)*2;matchedRetention=Math.hypot(...m.coherence)*2;
 const expected=disturbances*2*params.omega,err=Math.abs(Math.atan2(Math.sin(matchedPhase+expected),Math.cos(matchedPhase+expected)));
 $("clock-result").textContent="Same disturbance. Different time.";
 $("clock-status").textContent=disturbances+" pulses · linear coherence "+(100*linearRetention).toFixed(2)+"% · matched "+(100*matchedRetention).toFixed(2)+"%.";
 window.museumClockReceipt={disturbances,linearRetention,matchedRetention,matchedPhaseError:err};repaint();
};
$("reset-clock").onclick=()=>{if(!clockApi)return;linearState=clockApi.clockState();matchedState=clockApi.clockState();disturbances=0;linearPhase=matchedPhase=0;linearRetention=matchedRetention=1;$("clock-result").textContent="One rhythm.";$("clock-status").textContent="Both clocks are synchronized.";repaint()};
function selectRows(){
 let residual=B.map(r=>r.slice()),selected=[];
 for(let j=0;j<D;j++){
  let best=-1,k=-1;for(let i=0;i<N;i++){let n=dot(residual[i],residual[i]);if(n>best){best=n;k=i}}
  if(best<1e-20)throw Error("Measurement rank failure");
  selected.push(k);let v=residual[k].map(x=>x/Math.sqrt(best));
  residual=residual.map(r=>{let p=dot(r,v);return r.map((x,i)=>x-p*v[i])});
 }
 return selected;
}
function solve(A,b){
 let T=A.map((r,i)=>[...r,b[i]]);
 for(let j=0;j<D;j++){
  let k=j;for(let i=j+1;i<D;i++)if(Math.abs(T[i][j])>Math.abs(T[k][j]))k=i;
  [T[j],T[k]]=[T[k],T[j]];let v=T[j][j];if(Math.abs(v)<1e-12)throw Error("Singular measurements");
  for(let q=j;q<=D;q++)T[j][q]/=v;
  for(let i=0;i<D;i++)if(i!==j){let f=T[i][j];for(let q=j;q<=D;q++)T[i][q]-=f*T[j][q]}
 }
 return T.map(r=>r[D]);
}
function scramble(bytes){
 if(bytes.length>46)throw Error("Use at most 46 UTF-8 bytes.");
 let x=vec(D,i=>i===0?bytes.length:bytes[i-1]??0),signal=encode(x),n=randomVec(N),p=project(n),q=n.map((v,i)=>v-p[i]),scale=10000*Math.max(norm(signal),1)/norm(q);
 return signal.map((v,i)=>v+scale*q[i]);
}
function recover(y){let x=decode(y).map(Math.round),len=x[0];if(len<0||len>46||x.slice(1,len+1).some(v=>v<0||v>255))throw Error("Invalid recovered packet");return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(x.slice(1,len+1)))}
$("scramble").onclick=()=>{try{packet=scramble(new TextEncoder().encode($("secret").value));$("secret").value="";messageField=packet.slice();$("message-result").textContent="Gone."; $("message-status").textContent="10,000× complementary noise. Input cleared; only the noisy vector remains."; $("recover").disabled=false;repaint()}catch(e){$("message-status").textContent=e.message}};
$("recover").onclick=()=>{try{$("message-result").textContent=recover(packet);messageField=project(packet);$("message-status").textContent="Recovered by projection, not AI guessing.";repaint()}catch(e){$("message-status").textContent=e.message}};
$("hide").onclick=()=>{let x=randomVec(D),y=encode(x);measurements=pivots.map(i=>y[i]);originalNorm=norm(y);sculptureField=vec(N,()=>0);pivots.forEach((i,j)=>sculptureField[i]=measurements[j]);mask=new Set(pivots);$("sculpture-result").textContent="47 lights."; $("sculpture-status").textContent="78 values discarded. Only 47 coordinate measurements retained."; $("reconstruct").disabled=false;repaint()};
$("reconstruct").onclick=()=>{try{sculptureField=encode(solve(M,measurements));mask=null;let residual=Math.max(...pivots.map((i,j)=>Math.abs(sculptureField[i]-measurements[j])));$("sculpture-result").textContent="125 lights."; $("sculpture-status").textContent="Reconstructed from measurements · residual "+residual.toExponential(2);repaint()}catch(e){$("sculpture-status").textContent=e.message}};
$("refresh-oracle").onclick=async()=>{try{$("oracle-status").textContent="Opening the public ledger…";let r=await fetch("/Identity/grid/lab/qgnn-lolp/prospective/scorecard.json",{cache:"no-store",signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("HTTP "+r.status);let s=await r.json();if(s.schema!=="GRID-QGNN-PROSPECTIVE-1")throw Error("Unexpected receipt");$("oracle-count").textContent=s.scored+" scored";$("oracle-summary").textContent=s.pending+" sealed awaiting reveal · "+s.rejected+" rejected";$("oracle-status").textContent="Published "+s.as_of+". "+(s.scored?"See the source for matched errors.":"No measured forecast accuracy yet.")}catch(e){$("oracle-status").textContent="Live archive unavailable: "+e.message}};
async function init(){
 try{
  const {Carrier}=await import("/Time/engine/carrier.js");
  const [node,lin]=await Promise.all([import("/Time/engine/node.js"),import("/Time/engine/linalg.js")]);
  clockApi={...node,...lin};$("reset-clock").onclick();$("shake").disabled=false;$("reset-clock").disabled=false;
  car=new Carrier();let a=car.basis(6),b=car.basis(30);
  B=vec(N,i=>[...a.a.slice(i*a.m,(i+1)*a.m),...b.a.slice(i*b.m,(i+1)*b.m)]);
  if(B[0].length!==D)throw Error("Carrier rank mismatch");
  pivots=selectRows();M=pivots.map(i=>B[i].slice());
  // In-page executable checks using the same basis and actual solver.
  let tests=0,maxError=0;
  for(let j=0;j<16;j++){let x=randomVec(D),y=encode(x),z=encode(solve(M,pivots.map(i=>y[i])));maxError=Math.max(maxError,...y.map((v,i)=>Math.abs(v-z[i])));if(maxError>1e-9)throw Error("Reconstruction test failed");let msg="Wonder "+j+" 🕺";if(recover(scramble(new TextEncoder().encode(msg)))!==msg)throw Error("Message test failed");tests++}
  window.museumReceipt={rank:D,tests,maxReconstructionError:maxError,engine:"/Time/engine/carrier.js"};
  $("message-status").textContent="Ready. Everything happens in your browser.";
  $("sculpture-status").textContent="Ready. A new hidden sculpture each time.";
  $("scramble").disabled=false;$("hide").disabled=false;
 }catch(e){$("message-status").textContent="Carrier unavailable: "+e.message;$("sculpture-status").textContent="Carrier unavailable: "+e.message}
}
init();
