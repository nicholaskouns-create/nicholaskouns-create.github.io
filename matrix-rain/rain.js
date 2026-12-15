'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('rain'), ctx = canvas.getContext('2d', {alpha:false});
  const defaults = {theme:'classic',glyphs:'classic',speed:5,brightness:80,size:16,keepAwake:true};
  const key = 'matrix-rain.settings.v1';
  const classic = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$+-*/=%\"'#&_(),.;:?!\\|{}<>[]^~");
  const recursive = Array.from('ΣΓΛΨΩαΠℰℋ₄₇₁₂₅⊗→∞ρλκ∂∫√');
  const clamp = (v,lo,hi,fallback) => Number.isFinite(Number(v)) ? Math.min(hi,Math.max(lo,Math.round(Number(v)))) : fallback;
  function normalize(x) {
    x = x && typeof x === 'object' ? x : {};
    return {theme:x.theme==='spectral'?'spectral':'classic',glyphs:['classic','recursive','mixed'].includes(x.glyphs)?x.glyphs:'classic',
      speed:clamp(x.speed,1,10,5),brightness:clamp(x.brightness,15,100,80),size:clamp(x.size,10,28,16),keepAwake:typeof x.keepAwake==='boolean'?x.keepAwake:true};
  }
  let cfg = {...defaults};
  try { const saved=localStorage.getItem(key); if(saved)cfg=normalize(JSON.parse(saved)); } catch {}
  let dataRain=false,labOpen=false,wasPaused=false;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w=0,h=0,drops=[],last=0,frameId=0,awake=null,wakePending=false,wakeEpoch=0,interacted=false,quietTimer;
  function save(){try{localStorage.setItem(key,JSON.stringify(cfg));}catch{}}
  function resize() {
    const r=canvas.getBoundingClientRect();
    w=Math.max(1,r.width);h=Math.max(1,r.height);
    const dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);
    drops=Array.from({length:Math.ceil(w/cfg.size)},()=>-Math.random()*h/cfg.size);
  }
  function tick(t) {
    frameId=0;
    if(paused||document.hidden||labOpen)return;
    const interval=98-7*cfg.speed;
    if(t-last>=interval) {
      last=t;
      const spectral=cfg.theme==='spectral';
      ctx.globalAlpha=1;ctx.fillStyle=spectral?'rgba(3,13,13,.11)':'rgba(0,0,0,.085)';ctx.fillRect(0,0,w,h);
      ctx.font=cfg.size+'px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline='top';
      const chars=cfg.glyphs==='recursive'?recursive:cfg.glyphs==='mixed'?classic.concat(recursive):classic;
      ctx.globalAlpha=cfg.brightness/100;
      for(let i=0;i<drops.length;i++){
        const y=drops[i]*cfg.size;
        const head=Math.random();
        const data=dataRain&&window.MatrixRainData;
        ctx.fillStyle=spectral?(head>.96?'#ffad68':'#99f4cc'):(head>.97?'#dcffdc':'#00ff41');
        if(data){const j=i%7,p=data.weights[j]||0;ctx.globalAlpha=(cfg.brightness/100)*Math.min(1,.12+Math.sqrt(p));ctx.fillStyle=j===2||j===5?'#ffad68':'#99f4cc';ctx.fillText(String(j),i*cfg.size,y)}else ctx.fillText(chars[Math.floor(Math.random()*chars.length)],i*cfg.size,y);
        drops[i]+=1;
        if(y>h+cfg.size&&(Math.random()>.94||y>h*1.8))drops[i]=-Math.random()*h/cfg.size*.45;
      }
      ctx.globalAlpha=1;
    }
    if(dataRain&&window.MatrixRainData){const d=window.MatrixRainData;$('labHud').textContent='E47 · spectral weights\nProtected '+(100*d.protected).toFixed(4)+'% · Γ cycles '+d.cycles+' · '+(d.live?'LIVE':'snapshot')+'\nSuccess '+(100*d.success).toFixed(5)+'%\nColumn glyph J=0…6 · brightness ∝ √weight';}
    frameId=requestAnimationFrame(tick);
  }
  function schedule(){if(!frameId&&!paused&&!document.hidden&&!labOpen){last=0;frameId=requestAnimationFrame(tick)}}
  function stopFrames(){if(frameId)cancelAnimationFrame(frameId);frameId=0}
  function updateControls(){
    for(const k of ['theme','glyphs','speed','brightness','size'])$(k).value=String(cfg[k]);
    $('keepAwake').checked=cfg.keepAwake;
    $('speedValue').textContent=cfg.speed+'/10';
    $('brightnessValue').textContent=cfg.brightness+'%';
    $('sizeValue').textContent=cfg.size+' px';
    $('pause').textContent=paused?'Resume':'Pause';
  }
  const status = s => $('wakeStatus').textContent=s;
  async function releaseWake(){
    wakeEpoch++;
    const current=awake;awake=null;
    if(current&&!current.released){try{await current.release()}catch{}}
  }
  async function requestWake(){
    if(!cfg.keepAwake||paused||document.hidden||labOpen||!interacted)return;
    if(!('wakeLock' in navigator)){status('Wake lock unavailable on this browser; use Auto-Lock Never if desired.');return}
    if(awake&&!awake.released||wakePending)return;
    const epoch=wakeEpoch;wakePending=true;
    try{
      const sentinel=await navigator.wakeLock.request('screen');
      if(epoch!==wakeEpoch||!cfg.keepAwake||paused||document.hidden||labOpen){await sentinel.release();return}
      awake=sentinel;status('Screen wake lock active.');
      sentinel.addEventListener('release',()=>{if(awake===sentinel){awake=null;status('Wake lock released by system. Tap Start to retry.')}});
    }catch{status('Wake lock denied or unavailable. Check Auto-Lock and Low Power Mode.')}
    finally{wakePending=false}
  }
  function wake(){interacted=true;requestWake()}
  function setPaused(v){
    paused=v;updateControls();
    if(paused){if(dataRain)window.dispatchEvent(new Event('matrix-rain-stop-live'));stopFrames();releaseWake();status('Paused · screen wake lock released.')}
    else{schedule();wake()}
  }
  function showPanel(open){
    if(open&&dataRain)window.dispatchEvent(new Event('matrix-rain-stop-live'));
    $('panel').hidden=!open;$('settings').hidden=open;$('settings').setAttribute('aria-expanded',String(open));
    if(open)$('close').focus();else{$('settings').focus();quiet()}
  }
  function quiet(){clearTimeout(quietTimer);$('settings').classList.remove('quiet');quietTimer=setTimeout(()=>$('settings').classList.add('quiet'),3500)}
  canvas.addEventListener('click',()=>{wake();showPanel($('panel').hidden)});
  $('settings').addEventListener('click',()=>{wake();showPanel(true)});
  $('close').addEventListener('click',()=>showPanel(false));
  $('start').addEventListener('click',()=>{setPaused(false);showPanel(false)});
  $('pause').addEventListener('click',()=>setPaused(!paused));
  $('reset').addEventListener('click',()=>{cfg={...defaults};save();updateControls();resize();wake()});
  for(const k of ['theme','glyphs','speed','brightness','size']){
    $(k).addEventListener('input',()=>{cfg=normalize({...cfg,[k]:$(k).value});save();updateControls();if(k==='size'||k==='theme')resize()});
  }
  $('keepAwake').addEventListener('change',()=>{cfg.keepAwake=$('keepAwake').checked;save();if(cfg.keepAwake)wake();else{releaseWake();status('Screen wake lock disabled.')}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stopFrames();releaseWake()}else{schedule();requestWake()}});
  window.addEventListener('resize',resize,{passive:true});
  window.addEventListener('pageshow',()=>{resize();schedule();requestWake()});
  window.addEventListener('pagehide',()=>{stopFrames();releaseWake()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')showPanel(false);if(e.code==='Space'&&document.activeElement===document.body){e.preventDefault();setPaused(!paused)}});
  if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)$('installHelp').textContent='Installed web app · open from your Home Screen.';
  $('ambient').addEventListener('click',()=>{dataRain=false;window.dispatchEvent(new Event('matrix-rain-stop-live'));$('labHud').hidden=true;setPaused(false);showPanel(false)});
  window.addEventListener('matrix-lab-open',()=>{labOpen=true;wasPaused=paused;stopFrames();releaseWake()});
  window.addEventListener('matrix-lab-close',e=>{labOpen=false;if(e.detail.rain){dataRain=true;$('labHud').hidden=false;paused=false;showPanel(false)}else{paused=wasPaused;showPanel(true)}updateControls();schedule();wake()});
  updateControls();resize();schedule();quiet();
  if(paused)showPanel(true);
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{$('offline').textContent='Offline cache ready · no network needed for animation.'}).catch(()=>{$('offline').textContent='Offline cache unavailable. Online animation still works.'});
  }else $('offline').textContent='Offline installation is not supported by this browser.';
})();
