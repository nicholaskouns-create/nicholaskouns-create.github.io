const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
test('all install assets exist and scripts parse',()=>{
 const manifest=JSON.parse(read('manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
 for(const file of ['index.html','rain.js','sw.js','icon-180.png','icon-192.png','icon-512.png','share-v1.png']) assert.ok(fs.existsSync(path.join(__dirname,file)),file);
 for(const name of ['rain.js','sw.js']) new vm.Script(read(name));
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
