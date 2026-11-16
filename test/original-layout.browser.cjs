/* Native UI regression; API fixtures do not verify real delivery or billing. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('.temp/original-restored',{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try {
for(const series of ['portraits','pets','groups'])for(const width of [1920,1440,768,390]){
const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/api/**',route=>{const p=new URL(route.request().url()).pathname;let data={},status=200;if(p.endsWith('/auth/me'))data={user:{id:'fixture',email:'test@example.invalid'}};else if(p.endsWith('/runtime-config'))data={freeBetaMode:true};else if(p.endsWith('/analyze'))data={ok:true,subject:series==='pets'?'pet':'man',gender:'male',age_group:'adult',subject_count:series==='groups'?3:1,advisories:[]};else if(p.endsWith('/discovery/sessions'))data={session:{sessionId:'fixture'}};else if(p.endsWith('/select'))data={ok:true};else{status=503;data={error:'Isolated fixture'};}return route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});});
await page.goto('http://127.0.0.1:4261/'+series+'-simplified.next.html');await page.waitForTimeout(600);
assert.equal(await page.locator('#stage-c').count(),0);
await page.evaluate(async(series)=>{const response=await fetch('/homepage/assets/splash/'+(series==='pets'?'Pets_1A.jpg':series==='groups'?'group-master-a.jpg':'Portrait_2A.jpg'));const file=new File([await response.blob()],'photo.jpg',{type:'image/jpeg'});window.LitenDiscoveryBridge.uploadFiles([file]);},series);
await page.waitForFunction(()=>window.LitenDiscoveryBridge.photoReady(),{},{timeout:15000});
if(series==='groups') await page.evaluate(()=>document.getElementById('lgGoOn').click());
await page.evaluate(()=>document.body.classList.remove('rail-open','ux-groups-curator'));
const card=page.locator(series==='groups'?'#effectFloor .silo-card':'#stageScroll .effect-grid .card').first();await card.click();
await page.waitForFunction(()=>window.LitenDiscoveryBridge.selected().length===1);
await page.screenshot({path:'.temp/original-restored/'+series+'-'+width+'-effects.jpg',quality:88});
assert.equal(await page.locator('#optPickForMe:visible,#curPick4Btn:visible,#tourFab:visible,.curator:visible').count(),0);
await page.evaluate(()=>document.getElementById(window.LitenDiscoverySeries==='groups'?'curReviewBtn':'btnGoReview').click());
await page.waitForFunction(()=>document.body.classList.contains('is-format')||document.body.classList.contains('groups-shapes'));
assert.equal(await page.locator('#reviewView.active:visible').count(),0);
await page.screenshot({path:'.temp/original-restored/'+series+'-'+width+'-shape.jpg',quality:88});
await page.evaluate(()=>{if(window.LitenDiscoverySeries==='groups')document.getElementById('groupsCartBack').click();else hideAspect();});
assert.equal(await page.locator('body.is-format,body.groups-shapes,body.is-review').count(),0);
assert.equal(await page.evaluate(()=>window.LitenDiscoveryBridge.selected().length),1);assert.ok(await page.evaluate(()=>window.LitenDiscoveryBridge.photoReady()));
assert.deepEqual(errors,[]);console.log('PASS',series,width,'native upload, select, Shape, Back, preserved selection/photo');await page.close();
}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

