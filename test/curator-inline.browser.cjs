const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});try{
for(const series of ['portraits','pets','groups'])for(const width of [1920,390]){
 const page=await browser.newPage({viewport:{width,height:width===1920?1080:844},permissions:['camera'],reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));let fail=false;
 await page.route('**/api/**',async route=>{const p=new URL(route.request().url()).pathname;let data={},status=200;
 if(p.endsWith('/auth/me'))data={user:{id:'photo-fixture',email:'photo@example.invalid'}};
 else if(p.endsWith('/runtime-config'))data={freeBetaMode:true};
 else if(p.endsWith('/analyze')){await new Promise(r=>setTimeout(r,500));status=fail?500:200;data=fail?{error:'Analysis unavailable'}:{ok:true,subject:series==='pets'?'pet':'man',gender:'male',age_group:'adult',subject_count:series==='groups'?3:1,advisories:[]};}
 else if(p.endsWith('/discovery/sessions'))data={session:{sessionId:'photo-fixture'}};
 else if(p.endsWith('/select'))data={ok:true};else{status=503;data={error:'Isolated test fixture'};}
 return route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
 await page.goto('http://127.0.0.1:4261/'+series+'-simplified.next.html');
 const reject=page.getByRole('button',{name:'Reject Optional',exact:true});if(await reject.count())await reject.click();
 const strip=page.locator('.sc-strip[data-world=toys]');if(width>=768){await strip.click();assert.ok(await page.locator('.sc-index').isVisible());await page.locator('.sc-index-grid button').first().click();}else await strip.click();
 await page.locator('.sc-upload-panel').waitFor();assert.equal(await page.locator('.sc-upload-layer').evaluate(e=>getComputedStyle(e).position),'static');assert.equal(await page.locator('#stage-c').evaluate(e=>e.inert),false);
 const silos=await page.locator('.sc-curator [data-silo]').evaluateAll(es=>es.map(e=>e.dataset.silo));
 for(const id of silos){await page.locator('.sc-curator [data-silo="'+id+'"]').click();const effects=await page.locator('.sc-effect').evaluateAll(es=>es.map(e=>e.dataset.effect));assert.ok(effects.length);assert.ok(await page.evaluate(({effects,id})=>effects.every(e=>LitenDiscoveryBridge.registry.byId(e).category===id),{effects,id}));}
 const chooser=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();await(await chooser).setFiles(path.resolve('public/homepage/assets/splash/'+(series==='pets'?'Pets_1A.jpg':series==='groups'?'group-master-a.jpg':'Portrait_2A.jpg')));
 await page.waitForFunction(()=>window.LitenDiscoveryBridge.photoReady());await page.locator('.sc-inline-thumbnail').waitFor();await page.locator('.sc-inline-thumbnail').evaluate(e=>e.decode());
 assert.ok(await page.locator('.sc-inline-thumbnail').evaluate(e=>e.width>=100&&e.height>=100));assert.ok(await page.locator('.sc-upload-panel').isVisible());
 fail=true;
 const replacement=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();await(await replacement).setFiles(path.resolve('public/homepage/assets/splash/Portrait_3A.jpg'));
 await page.locator('[data-photo=retry]').waitFor();assert.ok(await page.locator('.sc-inline-thumbnail').isVisible());assert.ok((await page.locator('.sc-upload-status').innerText()).length>0);
 fail=false;await page.locator('[data-photo=retry]').click();await page.waitForFunction(()=>window.LitenDiscoveryBridge.photoReady());await page.waitForFunction(()=>document.querySelector('.sc-upload-status').textContent==='Ready');
 await page.locator('.sc-effect').first().click();await page.locator('.sc-select').click();assert.equal(await page.locator('.sc-effect[aria-pressed=true]').count(),1);
 await page.screenshot({path:'.temp/curator-photo-'+series+'-'+width+'.jpg',quality:92});
 await page.locator('[data-photo=camera]').click();await page.waitForFunction(()=>document.querySelector('.sc-camera video').videoWidth>0);await page.locator('[data-photo=capture]').click();await page.locator('[data-photo=use]').waitFor();
 await page.locator('[data-photo=use]').click();await page.waitForFunction(()=>window.LitenDiscoveryBridge.photoReady() && document.querySelector('.sc-upload-status').textContent==='Ready');
 await page.locator('#sc-back').click();if(width>=768){await strip.dblclick();assert.ok(await page.locator('.sc-gallery').isVisible());}else await strip.click();
 assert.ok(await page.locator('.sc-inline-thumbnail').isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 await page.screenshot({path:'.temp/curator-final-'+series+'-'+width+'.jpg',quality:92});console.log('PASS inline photo, camera, silos, selection, resume',series,width);await page.close();
}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

