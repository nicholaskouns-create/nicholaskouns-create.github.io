const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
test('all install assets exist and scripts parse',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
 for(const file of ['index.html','rain.js','engine.js','lab.js','engine-receipt.json','sw.js','icon-180.png','icon-192.png','icon-512.png','share-v1.png']) assert.ok(fs.existsSync(path.join(__dirname,file)),file);
 for(const name of ['rain.js','sw.js','engine.js','lab.js']) new vm.Script(read(name));
 const html=read('index.html');assert.match(html,/apple-touch-icon/);assert.match(html,/viewport-fit=cover/);
 for(const [file,w,h] of [['icon-180.png',180,180],['icon-192.png',192,192],['icon-512.png',512,512],['share-v1.png',1200,630]]){
  const png=fs.readFileSync(path.join(__dirname,file));assert.equal(png.readUInt32BE(0),0x89504e47);assert.equal(png.readUInt32BE(16),w);assert.equal(png.readUInt32BE(20),h);
 }
});
test('animation boots, draws, resizes and pauses',()=>{
 const listeners={},elements={},frames=new Map();let seq=0,draws=0;
 const ctx={setTransform(){},fillRect(){},fillText(){draws++}};
 const make=id=>({id,hidden:id==='panel',style:{},checked:false,value:'',textContent:'',classList:{add(){},remove(){}},focus(){},setAttribute(){},addEventListener(n,f){listeners[id+':'+n]=f},getBoundingClientRect(){return{width:390,height:844}},getContext(){return ctx}});
 const doc={hidden:false,body:{},getElementById(id){return elements[id]||(elements[id]=make(id))},addEventListener(n,f){listeners['document:'+n]=f}};
 const win={devicePixelRatio:3,matchMedia:()=>({matches:false}),addEventListener(n,f){listeners['window:'+n]=f}};
 vm.runInNewContext(read('rain.js'),{document:doc,window:win,navigator:{},localStorage:{getItem(){return null},setItem(){}},matchMedia:win.matchMedia,requestAnimationFrame(f){frames.set(++seq,f);return seq},cancelAnimationFrame(id){frames.delete(id)},clearTimeout(){},setTimeout(){return 1}});
 assert.equal(elements.rain.width,780);assert.equal(elements.rain.height,1688);
 const [id,f]=[...frames][0];frames.delete(id);f(100);assert.ok(draws>0);
 listeners['rain:click']();assert.equal(elements.panel.hidden,false);
 listeners['pause:click']();assert.equal(frames.size,0);
 listeners['start:click']();assert.equal(elements.panel.hidden,true);assert.equal(frames.size,1);
 elements.size.value='24';listeners['size:input']();assert.equal(elements.sizeValue.textContent,'24 px');
 listeners['document:visibilitychange']();assert.ok(frames.size<=1);
});

test('joint-state entanglement and E47 operator identities',()=>{const E=require('./engine.js')();const p=E.probabilities(E.run(E.preset('bell')));assert.ok(Math.abs(p[0]-.5)<1e-12&&Math.abs(p[3]-.5)<1e-12);assert.ok(Math.abs(E.bloch(E.run(E.preset('bell')),0).purity-.5)<1e-12);const traces=Array(7).fill(0);for(let i=0;i<125;i++)for(let j=0;j<7;j++)traces[j]+=E.sector(E.basis(i),j)[2*i];for(let j=0;j<7;j++)assert.ok(Math.abs(traces[j]-E.dims[j])<1e-9);const f=E.filter(E.mix(.376),20);assert.ok(Math.abs(f.success-(.376+.624*(15/17)**40))<1e-10);for(let x=0;x<8;x++){const v=E.run(E.preset('qft'),E.basis(x));for(let y=0;y<8;y++){const a=2*Math.PI*x*y/8;assert.ok(Math.hypot(v[2*y]-Math.cos(a)/Math.sqrt(8),v[2*y+1]-Math.sin(a)/Math.sqrt(8))<1e-12)}}});

test('laboratory and optional live rain are installed and scoped',()=>{const html=read('index.html'),lab=read('lab.js'),rain=read('rain.js'),sw=read('sw.js');for(const id of ['laboratory','openLab','labRain','labLive','labHud'])assert.ok(html.includes('id="'+id+'"'));assert.match(html,/content="e47-lab-v3"/);assert.match(lab,/E\.filter\(state,1,'gamma'\)/);assert.match(lab,/setInterval\(advanceLive,1000\)/);assert.match(rain,/matrix-rain-stop-live/);for(const asset of ['engine.js','lab.js','engine-receipt.json'])assert.ok(sw.includes(asset));});
