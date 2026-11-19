const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const out=path.resolve('.temp/refined-2026-11-19');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});try{
for(const series of ['portraits','pets','groups'])for(const width of [1440]){
const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));let analyses=0;
await page.route('**/api/**',async route=>{const p=new URL(route.request().url()).pathname;let data={},status=200;
if(p.endsWith('/auth/me'))data={user:{id:'refined-fixture',email:'fixture@example.invalid'}};
else if(p.endsWith('/runtime-config'))data={freeBetaMode:true};
else if(p.endsWith('/analyze')){analyses++;await new Promise(r=>setTimeout(r,500));data={ok:true,subject:series==='pets'?'pet':'man',gender:'male',age_group:'adult',subject_count:series==='groups'?3:1,advisories:[]};if(analyses===1){status=503;data={ok:false,error:'Temporary analysis failure'};}}
else if(p.endsWith('/discovery/sessions'))data={session:{sessionId:'refined-fixture'}};else if(p.endsWith('/select'))data={ok:true};else{status=503;data={error:'Isolated fixture'};}
await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
await page.goto('http://127.0.0.1:4261/'+series+'-simplified.next.html');await page.locator('#stage-c').waitFor();
assert.ok(await page.locator('.sc-upload-layer').isHidden());assert.equal(await page.locator('.sc-world-card').count(),series==='groups'?3:4);
await page.screenshot({path:path.join(out,series+'-'+width+'-worlds.jpg'),quality:88});
if(width<768)await page.locator('.sc-strip[data-world=toys]').click();else await page.locator('.sc-world-card:has(.sc-strip[data-world=toys]) .sc-enter').click();
assert.ok(await page.locator('.sc-upload-layer').isHidden());
await page.locator('.sc-effect').first().click();await page.locator('.sc-select').click();const effect=await page.locator('.sc-effect').first().getAttribute('data-effect');
await page.locator('.sc-upload-panel').waitFor();assert.equal(await page.locator('.sc-upload-layer').evaluate(e=>getComputedStyle(e).backdropFilter),'none');
if(width>1024)assert.equal(await page.locator('.sc-upload-panel').evaluate(e=>e.offsetWidth),width/4+100);
await page.screenshot({path:path.join(out,series+'-'+width+'-upload.jpg'),quality:88});
const chooser=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();await(await chooser).setFiles(path.resolve('public/homepage/assets/splash/'+(series==='pets'?'Pets_1A.jpg':series==='groups'?'group-master-a.jpg':'Portrait_2A.jpg')));
await page.waitForFunction(()=>document.querySelector('#sc-upload-panel').getAttribute('aria-busy')==='true');
await page.locator('[data-photo=retry]').waitFor();await page.locator('[data-photo=retry]').click();
await page.locator('.sc-upload-layer').waitFor({state:'hidden',timeout:15000});
assert.deepEqual(await page.evaluate(()=>window.LitenDiscoveryBridge.selected()),[effect]);assert.equal(analyses,2);assert.ok(await page.locator('.sc-gallery').isVisible());
await page.locator('[data-photo=explore]').click();await page.waitForFunction(()=>!document.getElementById('sc-continue').disabled);
await page.screenshot({path:path.join(out,series+'-'+width+'-gallery.jpg'),quality:88});
await page.locator('.sc-effect').nth(1).click();await page.locator('.sc-select').click();assert.ok(await page.locator('.sc-upload-layer').isHidden());assert.equal(analyses,2);
await page.locator('#sc-continue').click();await page.waitForFunction(()=>document.getElementById('stage-c').classList.contains('sc-in-shape'));
await page.screenshot({path:path.join(out,series+'-'+width+'-shape.jpg'),quality:88});
console.log('PASS',series,width,JSON.stringify(await page.evaluate(()=>window.LitenUploadTiming.samples)));assert.deepEqual(errors,[]);await page.close();
}
for(const width of [1440,390]){const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4261/homepage-refined.next.html');await page.waitForTimeout(300);const reject=page.getByRole('button',{name:'Reject Optional',exact:true});if(await reject.count())await reject.click();assert.equal(await page.locator('#splash-title').textContent(),'Your Photos. Endless Possibilities.');assert.equal(await page.locator('#groups-hero').getAttribute('data-presentation'),'triptych');assert.ok(await page.locator('.splash-presentation').isVisible());await page.screenshot({path:path.join(out,'homepage-'+width+'.jpg'),quality:88});assert.deepEqual(errors,[]);await page.close();console.log('PASS homepage',width);}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
