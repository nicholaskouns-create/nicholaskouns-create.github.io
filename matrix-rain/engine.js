'use strict';
const createMatrixEngine = function createEngine(){
 const N=128,D=125,roots=[0,2,6,12,20,30,42],dims=[1,9,25,28,27,22,13],kap=roots.map(c=>(c-6)*(c-30)),gamma=kap.map(k=>1-k*k/99144);
 const zero=()=>new Float64Array(2*N),basis=i=>{const v=zero();v[2*i]=1;return v},copy=v=>new Float64Array(v),norm2=v=>v.reduce((s,x)=>s+x*x,0);
 const dot=(a,b)=>{let re=0,im=0;for(let i=0;i<a.length;i+=2){re+=a[i]*b[i]+a[i+1]*b[i+1];im+=a[i]*b[i+1]-a[i+1]*b[i]}return [re,im]};
 const normalize=v=>{const n=Math.sqrt(norm2(v));if(n<1e-14)throw Error('Zero-probability outcome');return v.map(x=>x/n)};
 const C=Array.from({length:D},()=>new Float64Array(D));
 const digits=i=>[Math.floor(i/25),Math.floor(i/5)%5,i%5],index=d=>25*d[0]+5*d[1]+d[2];
 for(let i=0;i<D;i++){const d=digits(i),m=6-d.reduce((a,b)=>a+b,0);C[i][i]+=m*(m+1);
   for(let a=0;a<3;a++)if(d[a]>0){const u=d.slice(),x=Math.sqrt(d[a]*(5-d[a]));u[a]--;for(let b=0;b<3;b++)if(u[b]<4){const v=u.slice();v[b]++;C[index(v)][i]+=x*Math.sqrt((u[b]+1)*(4-u[b]));}}}
 const mul=v=>{const o=zero();for(let i=0;i<D;i++)for(let j=0;j<D;j++){const x=C[i][j];if(x){o[2*i]+=x*v[2*j];o[2*i+1]+=x*v[2*j+1]}}return o};
 function sector(v,s){let x=copy(v);x.fill(0,2*D);for(let j=0;j<7;j++)if(j!==s){const y=mul(x),den=roots[s]-roots[j];for(let i=0;i<2*D;i++)y[i]=(y[i]-roots[j]*x[i])/den;x=y}return x}
 const decompose=v=>roots.map((_,i)=>sector(v,i));
 const sum=(parts,weights)=>{const o=zero();parts.forEach((v,j)=>{const z=weights[j],a=typeof z==='number'?z:z[0],b=typeof z==='number'?0:z[1];for(let i=0;i<v.length;i+=2){o[i]+=a*v[i]-b*v[i+1];o[i+1]+=b*v[i]+a*v[i+1]}});return o};
 const project=v=>sum([sector(v,2),sector(v,5)],[1,1]);
 const probabilities=v=>Array.from({length:N},(_,i)=>v[2*i]**2+v[2*i+1]**2);
 const weights=v=>decompose(v).map(norm2);
 function filter(v,n=1,kind='gamma'){const parts=decompose(v);const a=kind==='project'?[0,0,1,0,0,1,0]:kind==='phi4'?kap.map(k=>{const x=(k/432)**2;return(1-2176*x/353+2048*x*x/353)**n}):gamma.map(g=>g**n);const out=sum(parts,a);const p=norm2(out);return {state:p>1e-28?normalize(out):null,success:p}}
 function reflect(v){const p=project(v);return p.map((x,i)=>2*x-v[i])}
 function evolve(v,t,lambda=0){const o=sum(decompose(v),roots.map((c,j)=>{const x=-(c+lambda*kap[j]**2/186624)*t;return [Math.cos(x),Math.sin(x)]}));for(let i=2*D;i<2*N;i++)o[i]=v[i];return o}
 const gates={H:[Math.SQRT1_2,0,Math.SQRT1_2,0,Math.SQRT1_2,0,-Math.SQRT1_2,0],X:[0,0,1,0,1,0,0,0],Y:[0,0,0,-1,0,1,0,0],Z:[1,0,0,0,0,0,-1,0],S:[1,0,0,0,0,0,0,1],T:[1,0,0,0,0,0,Math.SQRT1_2,Math.SQRT1_2]};
 function gate(v,g,q,c=0,theta=0){if(!Number.isInteger(q)||q<0||q>6||(['CX','SWAP','CP'].includes(g)&&(!Number.isInteger(c)||c<0||c>6||q===c)))throw Error('Invalid gate qubits');const o=copy(v),bit=1<<q,ctrl=1<<c;
 if(g==='CX'||g==='SWAP'){for(let i=0;i<N;i++){let j=i;if(g==='CX'){if(i&ctrl)j=i^bit}else if(Boolean(i&ctrl)!==Boolean(i&bit))j=i^ctrl^bit;o[2*j]=v[2*i];o[2*j+1]=v[2*i+1]}return o}
 if(g==='CP'){const a=Math.cos(theta),b=Math.sin(theta);for(let i=0;i<N;i++)if((i&ctrl)&&(i&bit)){o[2*i]=a*v[2*i]-b*v[2*i+1];o[2*i+1]=b*v[2*i]+a*v[2*i+1]}return o}
 const M=gates[g];if(!M)throw Error('Unknown gate');
 for(let i=0;i<N;i++)if(!(i&bit)){const j=i|bit,a=v[2*i],b=v[2*i+1],x=v[2*j],y=v[2*j+1];o[2*i]=M[0]*a-M[1]*b+M[2]*x-M[3]*y;o[2*i+1]=M[0]*b+M[1]*a+M[2]*y+M[3]*x;o[2*j]=M[4]*a-M[5]*b+M[6]*x-M[7]*y;o[2*j+1]=M[4]*b+M[5]*a+M[6]*y+M[7]*x}return o}
 function sample(v,r=Math.random()){const p=probabilities(v);let s=0;for(let i=0;i<N;i++){s+=p[i];if(r<s)return i}return p.findLastIndex(x=>x>0)}
 function measure(v,q,r=Math.random()){const b=1<<q,p=probabilities(v).reduce((s,x,i)=>s+((i&b)?x:0),0),value=r<p?1:0,o=copy(v);for(let i=0;i<N;i++)if(Number(Boolean(i&b))!==value){o[2*i]=0;o[2*i+1]=0}return {state:normalize(o),value,probability:value?p:1-p}}
 function bloch(v,q){const b=1<<q;let x=0,y=0,z=0;for(let i=0;i<N;i++)if(!(i&b)){const j=i|b,a=v[2*i],d=v[2*i+1],c=v[2*j],e=v[2*j+1];x+=2*(a*c+d*e);y+=2*(a*e-d*c);z+=a*a+d*d-c*c-e*e}const r=Math.min(1,Math.hypot(x,y,z)),p=(1+r)/2,h=p=>p>0?-p*Math.log2(p):0;return {x,y,z,purity:(1+r*r)/2,entropy:h(p)+h(1-p)}}
 function preset(name){if(name==='bell')return [{g:'H',q:0},{g:'CX',q:1,c:0}];if(name==='ghz')return [{g:'H',q:0},{g:'CX',q:1,c:0},{g:'CX',q:2,c:1}];if(name==='super')return Array.from({length:3},(_,q)=>({g:'H',q}));if(name==='qft'){const a=[];for(let j=2;j>=0;j--){a.push({g:'H',q:j});for(let k=j-1;k>=0;k--)a.push({g:'CP',q:j,c:k,theta:Math.PI/2**(j-k)})}a.push({g:'SWAP',q:0,c:2});return a}return []}
 const run=(ops,v=basis(0))=>ops.reduce((s,o)=>gate(s,o.g,o.q,o.c,o.theta),v);
 let pvec,qvec;for(let i=0;i<D&&(!pvec||!qvec);i++){const p=project(basis(i));if(!pvec&&norm2(p)>1e-8)pvec=normalize(p);const q=basis(i).map((x,j)=>x-p[j]);if(!qvec&&norm2(q)>1e-8)qvec=normalize(q)}
 // choose the slowest complementary sector explicitly for the prepared leakage experiment
 for(let i=0;i<D;i++){const q=sector(basis(i),3);if(norm2(q)>1e-8){qvec=normalize(q);break}}
 const mix=p=>sum([pvec,qvec],[Math.sqrt(p),Math.sqrt(1-p)]);
 function thermal(beta){const r=.88*Math.exp(-24*beta),p=r/(1+r),x=24*beta;return {p,energy:6+24*p,heat:x*x*p*(1-p),logZ:Math.log(25)-6*beta+Math.log1p(r)}}
 function dephase(v,t){const ps=weights(v);const block=(a,b)=>Math.sqrt(ps[a]*ps[b])*Math.exp(-.5*t*((kap[a]-kap[b])/432)**2);let purity=0;for(let i=0;i<7;i++)for(let j=0;j<7;j++)purity+=block(i,j)**2;const overflow=probabilities(v).slice(D).reduce((a,b)=>a+b,0);return {purity:purity+overflow*overflow,protectedCoherence:block(2,5),leakageCoherence:Math.hypot(...[0,1,3,4,6].flatMap(j=>[block(2,j),block(5,j)])),pop:ps}}
 function geometry(a,b){const z=dot(a,b),f=Math.min(1,z[0]**2+z[1]**2);return {fidelity:f,distance:Math.acos(Math.sqrt(f))}}
 function currents(v,i){const a=v[2*i],b=v[2*i+1],links=[];for(let j=0;j<D;j++)if(j!==i&&Math.abs(C[i][j])>1e-12){const flow=2*C[i][j]*(a*v[2*j+1]-b*v[2*j]);links.push({j,flow})}return links}
 // moving one selected line into a complementary direction: a specified illustrative U(1) Berry loop, embedded in the degenerate bundle
 function berry(theta,steps=128){const u=Math.cos(theta/2)**2,v=Math.sin(theta/2)**2,phi=2*Math.PI/steps;const phase=-steps*Math.atan2(v*Math.sin(phi),u+v*Math.cos(phi));return {discrete:Math.atan2(Math.sin(phase),Math.cos(phase)),analytic:Math.atan2(Math.sin(-2*Math.PI*v),Math.cos(-2*Math.PI*v))}}
 return {N,D,roots,dims,kap,gamma,C,basis,copy,norm2,dot,normalize,sector,decompose,project,probabilities,weights,filter,reflect,evolve,gate,sample,measure,bloch,preset,run,mix,thermal,dephase,geometry,currents,berry};
};
if(typeof module!=='undefined'&&module.exports)module.exports=createMatrixEngine;else window.MatrixEngine=createMatrixEngine();
