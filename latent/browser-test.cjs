const {chromium}=require('playwright');const assert=require('node:assert/strict');(async()=>{const b=await chromium.launch({headless:true});try{const context=await b.newContext({acceptDownloads:true});const p=await context.newPage();await p.route('**/*',r=>{const u=new URL(r.request().url());return ['127.0.0.1','localhost'].includes(u.hostname)||['blob:','data:'].includes(u.protocol)?r.continue():r.abort();});p.on('pageerror',e=>console.error(e));p.on('console',m=>{if(m.text().startsWith('LATENT_COQ_PROGRESS')||m.type()==='error')console.log(m.type(),m.text().slice(0,1800));});p.on('response',r=>{if(r.status()>=400&&r.url().includes('/latent/'))console.log('HTTP '+r.status()+' '+r.url());});await p.goto('http://127.0.0.1:8765/latent/');await p.waitForFunction(()=>crossOriginIsolated&&!!navigator.serviceWorker.controller,{},{timeout:60000});await p.locator('#archive').setInputFiles(process.argv[2]);await p.waitForFunction(()=>document.querySelector('#environment').textContent.includes('files found'),{},{timeout:600000});console.log(await p.locator('#installstatus').innerText());await p.reload();await p.waitForFunction(()=>document.querySelector('#environment').textContent.includes('files found'),{},{timeout:60000});if(process.env.LATENT_TARGET==='projector'){
 const matrix=await context.newPage();
 await matrix.route('**/*',r=>{const u=new URL(r.request().url());return ['127.0.0.1','localhost'].includes(u.hostname)||['blob:','data:'].includes(u.protocol)?r.continue():r.abort();});
 await p.goto('http://127.0.0.1:8765/latent/?proof=projector-preservation&engine=lean');
 await p.waitForFunction(()=>document.querySelector('#source').value.includes('theorem projector_step'),{},{timeout:60000});
 await p.waitForFunction(()=>document.querySelector('[data-spectral-kind="LATENT"]'),{},{timeout:60000});
 await matrix.goto('http://127.0.0.1:8765/matrix-quantum-simulator/app.html');
 await matrix.waitForFunction(()=>!!window.MatrixReceipt,{},{timeout:30000});
 for(const preset of ['bell','ghz','sup']){
  await matrix.locator('[data-pre="'+preset+'"]').click();
  const d=matrix.waitForEvent('download');await matrix.click('#receipt-export');await d;
  await matrix.waitForFunction(()=>document.querySelector('[data-spectral-kind="MATRIX"]'),{},{timeout:30000});
 }
 await p.waitForFunction(async()=>{const m=await import('/latent/circuit.mjs');return m.localReadout('LATENT').received.MATRIX===3},{},{timeout:30000});
 const mr=await matrix.evaluate(async()=> (await import('/latent/circuit.mjs')).localReadout('MATRIX'));
 assert.equal(mr.cases,2);
 await matrix.reload();await matrix.waitForFunction(()=>!!window.MatrixReceipt);
 const restored=await matrix.evaluate(async()=> (await import('/latent/circuit.mjs')).localReadout('MATRIX'));
 assert.equal(restored.cases,2);assert.deepEqual(restored.weights_79,mr.weights_79);
 console.log('MATRIX reload restored local learner weights and case count.');
 for(const e of ['lean','coq']){
  await p.selectOption('#engine',e);await p.click('#projector-load');
  await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Loaded'),{},{timeout:60000});
  await p.click('#run');await p.waitForFunction(()=>['ACCEPTED','REJECTED','ERROR'].includes(document.querySelector('#status').textContent),{},{timeout:1000000});
  console.log('PROJECTOR '+e+' '+await p.locator('#output').innerText());assert.equal(await p.locator('#status').innerText(),'ACCEPTED');
 }
 await matrix.waitForFunction(async()=> (await import('/latent/circuit.mjs')).localReadout('MATRIX').received.LATENT===2,{},{timeout:30000});
 console.log('MATRIX -> LATENT: 3 actual exported receipts; LATENT -> MATRIX: 2 actual compiler receipts; MATRIX local fits: 2.');
 await matrix.close();return;
}if(process.env.LATENT_TARGET==='coq-reals'){await p.selectOption('#engine','coq');await p.locator('#source').fill('Require Import Reals Lra.\nOpen Scope R_scope.\nTheorem latent_real_probe : forall x:R, x > 0 -> x + 1 > 0. Proof. intros; lra. Qed.\nPrint Assumptions latent_real_probe.');await p.click('#run');await p.waitForFunction(()=>['ACCEPTED','REJECTED','ERROR'].includes(document.querySelector('#status').textContent),{},{timeout:660000});console.log('COQ REAL PROBE '+await p.locator('#output').innerText());assert.equal(await p.locator('#status').innerText(),'ACCEPTED');return;}if(process.env.LATENT_TARGET==='invariance'){await p.click('#invariantpair');await p.waitForFunction(()=>['PASS','FAIL','ERROR'].includes(document.querySelector('#status').textContent),{},{timeout:1000000});console.log('INVARIANCE PACK '+await p.locator('#output').innerText());assert.equal(await p.locator('#status').innerText(),'PASS');return;}await p.click('#suite');await p.waitForFunction(()=>['PASS','FAIL','ERROR'].includes(document.querySelector('#status').textContent),{},{timeout:900000});console.log(await p.locator('#output').innerText());assert.equal(await p.locator('#status').innerText(),'PASS');for(const e of ['lean','coq']){await p.selectOption('#engine',e);await p.click('#load');await p.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Loaded'));await p.click('#run');await p.waitForFunction(()=>['ACCEPTED','REJECTED','ERROR'].includes(document.querySelector('#status').textContent),{},{timeout:660000});console.log(await p.locator('#output').innerText());assert.equal(await p.locator('#status').innerText(),'ACCEPTED');}await p.click('#flowpair');await p.waitForFunction(()=>['PASS','FAIL','ERROR'].includes(document.querySelector('#status').textContent),{},{timeout:1000000});console.log('FLOW PACK '+await p.locator('#output').innerText());assert.equal(await p.locator('#status').innerText(),'PASS');}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});