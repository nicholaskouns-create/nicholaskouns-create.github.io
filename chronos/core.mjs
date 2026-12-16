// CHRONOS · actual WaveForge state, moving E47, reversible Rubik geometry.
export const SCHEMA="chronos-wave-rubik-v1", N=125, SCALE=1000000, STEPS=5;
export const MOVES=["R","L","U","D","F","B","L2","M","R2","B2","S","F2","D2","E","U2"];
const specs=[[0,4,1],[0,0,-1],[2,4,1],[2,0,-1],[1,4,1],[1,0,-1],[0,1,1],[0,2,1],[0,3,1],[1,1,1],[1,2,1],[1,3,1],[2,1,1],[2,2,1],[2,3,1]];
const idx=(x,y,z)=>25*x+5*y+z;
export function permutation(move){
 const inv=move.endsWith("'"),m=MOVES.indexOf(inv?move.slice(0,-1):move);if(m<0)throw Error("Unknown move");
 const [axis,layer,sign]=specs[m],p=new Uint8Array(N);
 for(let i=0;i<N;i++){let x=Math.floor(i/25),y=Math.floor(i/5)%5,z=i%5,a=x,b=y,c=z;
 if([x,y,z][axis]===layer){let s=sign*(inv?-1:1);if(axis===0){b=s===1?4-z:z;c=s===1?y:4-y;}if(axis===1){a=s===1?z:4-z;c=s===1?4-x:x;}if(axis===2){a=s===1?y:4-y;b=s===1?4-x:x;}}
 p[i]=idx(a,b,c);}return p;
}
export function compose(moves){let p=Uint8Array.from({length:N},(_,i)=>i);for(const m of moves){const q=permutation(m);p=p.map(i=>q[i]);}return p;}
export function apply(x,p){if(x.length!==N)throw Error("Carrier length");const y=new x.constructor(N);for(let i=0;i<N;i++)y[p[i]]=x[i];return y;}
export function inverse(p){const q=new Uint8Array(N);for(let i=0;i<N;i++)q[p[i]]=i;return q;}
export function transport(P,p){const Q=new Float64Array(N*N);for(let i=0;i<N;i++)for(let j=0;j<N;j++)Q[p[i]*N+p[j]]=P[i*N+j];return Q;}
export function canonical(x){if(x===null||typeof x==="boolean"||typeof x==="string")return JSON.stringify(x);if(typeof x==="number"&&Number.isSafeInteger(x))return JSON.stringify(x);if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";if(x&&Object.getPrototypeOf(x)===Object.prototype)return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";throw Error("Canonical transcript requires safe integers and plain JSON");}
const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
export const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
export function unhex(s,n){if(typeof s!=="string"||s.length!==n*2||!/^[0-9a-f]+$/i.test(s))throw Error("Invalid hexadecimal input ("+n+" bytes required)");return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));}
const q=x=>{const v=Math.round(x*SCALE);if(!Number.isSafeInteger(v)||v<-2147483648||v>2147483647)throw Error("Field quantization overflow");return v||0;};
const options={N:96,f:.075,material:"vacuum",geometry:"double",slitSep:24,slitWidth:7,src:[.23,.5],amp:3};
function fieldDigest(Core,f){const a=new Uint8Array(f.size*12),d=new DataView(a.buffer);let off=0;for(const v of [f.ez,f.hx,f.hy])for(const x of v){d.setInt32(off,q(x),false);off+=4;}return Core.sha256Hex(a);}
export function snapshot(Core,epoch,tick){if(!Number.isSafeInteger(epoch)||epoch<0||!Number.isInteger(tick)||tick<1||tick>220)throw Error("Epoch ≥0; tick 1–220 required");const f=new Core.Waveforge(options),fold=new Float64Array(N);let prev;
 for(let j=0;j<tick*STEPS;j++){if(j===(tick-1)*STEPS)prev=fieldDigest(Core,f);f.step();if(j>=(tick-1)*STEPS){const z=j%STEPS;for(let x=0;x<5;x++)for(let y=0;y<5;y++){const u=Math.round(x*(f.N-1)/4),v=Math.round(y*(f.N-1)/4);fold[idx(x,y,z)]=q(f.at(u,v))/SCALE;}}}
 const transcript={schema:SCHEMA,epoch,tick,fieldEngine:Core.APP_VERSION,grid:96,steps:tick*STEPS,quantization:SCALE,clockConvention:"matched-rest-omega-pi-over-4-dt-1-over-20",previousField:prev,field:fieldDigest(Core,f),fold:Array.from(fold,q)};
 return {transcript,digest:Core.sha256Hex(ascii(canonical(transcript))),fold,field:f};
}
export function clockWitness(clock,tick){clock.advance(tick/20);const s=clock.state();return {tau:s.tau,coordinateTime:s.t,phaseTime:s.phaseTime,lapse:s.lapse,phase:clock.p.omega*s.tau,phaseError:Math.abs(s.phaseTime-s.tau),retention:s.deterministic.retention};}
export function geometry(Core,fold,moves){const K=Core.buildKernel(Core.e47Census()),p=compose(moves),ip=inverse(p),P=K.P,Q=transport(P,p),protectedWave=Core.matvec(P,fold,N),scrambled=apply(fold,p),protectedScrambled=apply(protectedWave,p),restored=apply(scrambled,ip),r=Core.matvec(Q,scrambled,N);const norm=x=>Math.sqrt(x.reduce((a,b)=>a+b*b,0)),diff=(x,y)=>norm(x.map((v,i)=>v-y[i]));let trace=0;for(let i=0;i<N;i++)trace+=Q[i*N+i];return {scrambled,restored,protectedWave,protectedScrambled,permutation:p,rank:Math.round(trace),projectorResidual:diff(Core.matmul(Q,Q,N),Q),intertwiningResidual:diff(r,protectedScrambled),recoveryResidual:diff(restored,fold),protectedEnergy:norm(protectedWave)**2,complementEnergy:norm(fold.map((v,i)=>v-protectedWave[i]))**2};}
const encode=s=>new TextEncoder().encode(s);
async function material(secret,salt,digest,role,len){const key=await crypto.subtle.importKey("raw",unhex(secret,32),"HKDF",false,["deriveBits"]);return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info:encode(SCHEMA+"/"+role+"/"+digest)},key,len*8));}
export async function sequence(secret,salt,digest){const out=[];for(let b=0;out.length<32&&b<16;b++){const bytes=await material(secret,salt,digest,"moves/"+b,64);for(const v of bytes){if(v>=240)continue;const i=v%30;out.push(MOVES[i%15]+(i>=15?"'":""));if(out.length===32)break;}}if(out.length!==32)throw Error("Move derivation failed");return out;}
function permuteBytes(bytes,p){if(bytes.length%N)throw Error("Invalid block length");const y=new Uint8Array(bytes.length);for(let j=0;j<bytes.length;j+=N)y.set(apply(bytes.slice(j,j+N),p),j);return y;}
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function keyFor(secret,salt,digest){return crypto.subtle.importKey("raw",await material(secret,salt,digest,"aead",32),"AES-GCM",false,["encrypt","decrypt"]);}
export async function seal(secret,snap,message){const bytes=encode(message);if(bytes.length>65536)throw Error("Message limit 64 KiB");const salt=random(16),iv=random(12),moves=await sequence(secret,salt,snap.digest),p=compose(moves);const block=new Uint8Array(Math.ceil((4+bytes.length)/N)*N);new DataView(block.buffer).setUint32(0,bytes.length,false);block.set(bytes,4);const header={schema:SCHEMA,epoch:snap.transcript.epoch,tick:snap.transcript.tick,digest:snap.digest,salt:hex(salt),iv:hex(iv)};const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encode(canonical(header))},await keyFor(secret,salt,snap.digest),permuteBytes(block,p));return {packet:{header,ciphertext:hex(new Uint8Array(ciphertext))},moves};}
export async function open(Core,secret,packet){const h=packet?.header;if(!h||h.schema!==SCHEMA||Object.keys(h).sort().join(",")!=="digest,epoch,iv,salt,schema,tick")throw Error("Invalid packet header");unhex(h.digest,32);const salt=unhex(h.salt,16),iv=unhex(h.iv,12);if(typeof packet.ciphertext!=="string"||packet.ciphertext.length>132000||packet.ciphertext.length<282||packet.ciphertext.length%2)throw Error("Invalid ciphertext size");const ct=unhex(packet.ciphertext,packet.ciphertext.length/2),snap=snapshot(Core,h.epoch,h.tick);if(snap.digest!==h.digest)throw Error("Wave replay mismatch");const moves=await sequence(secret,salt,h.digest);const raw=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:encode(canonical(h))},await keyFor(secret,salt,h.digest),ct));const block=permuteBytes(raw,inverse(compose(moves))),n=new DataView(block.buffer).getUint32(0,false);if(n>block.length-4||n>65536||block.slice(n+4).some(v=>v!==0))throw Error("Invalid decoded message");return {message:new TextDecoder("utf-8",{fatal:true}).decode(block.slice(4,n+4)),moves,snap};}
