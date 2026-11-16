/* Native file readers and validation handlers; API responses are isolated fixtures. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const out=path.resolve('.temp/stage-c-photo');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try{for(const series of ['portraits','pets','groups'])for(const [width,height] of [[1920,1080],[1660,900],[1440,900],[1280,800],[1024,768],[768,1024],[430,932],[390,844]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>{
   const p=new URL(route.request().url()).pathname;let data={},status=200;
   if(p.endsWith('/auth/me'))data={user:{id:'photo-fixture',email:'photo@example.invalid'}};
   else if(p.endsWith('/runtime-config'))data={freeBetaMode:true};
   else if(p.endsWith('/analyze'))data={ok:true,subject:series==='pets'?'pet':'man',gender:'male',age_group:'adult',subject_count:series==='groups'?3:1,advisories:[]};
   else if(p.endsWith('/discovery/sessions'))data={session:{sessionId:'photo-fixture'}};
   else if(p.endsWith('/select'))data={ok:true};
   else {status=503;data={error:'Isolated photo fixture'};}
   return route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  });
  await page.goto('http://127.0.0.1:4261/'+series+'-simplified.next.html');
  const reject=page.getByRole('button',{name:'Reject Optional',exact:true});if(await reject.count())await reject.click();
  await page.locator('.sc-upload-panel').waitFor();await page.waitForLoadState('networkidle');
  assert.ok(await page.locator('#stage-c').evaluate(e=>e.inert));
  await page.locator('[data-photo=camera]').focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.photo),'close-upload');
  await page.keyboard.press('Shift+Tab');assert.equal(await page.evaluate(()=>document.activeElement.dataset.photo),'camera');
  await page.locator('.sc-upload-panel').focus();
  assert.equal(await page.locator('.sc-drop').evaluate(e=>getComputedStyle(e).borderTopStyle),'dashed');
  assert.ok(await page.locator('.sc-upload-panel').evaluate(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}));
  if(width>1024)assert.equal(await page.locator('.sc-upload-panel').evaluate(e=>e.offsetWidth),width/4);
  await page.screenshot({path:path.join(out,series+'-upload-'+width+'.png')});
  const choose=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();
  await(await choose).setFiles(path.resolve('public/homepage/assets/splash/'+(series==='pets'?'Pets_1A.jpg':series==='groups'?'group-master-a.jpg':'Portrait_2A.jpg')));
  await page.locator('.sc-upload-layer').waitFor({state:'hidden',timeout:10000});
  assert.ok(await page.evaluate(()=>window.LitenDiscoveryBridge.photoReady()));
  assert.equal(await page.locator('.sc-world-card').count(),series==='groups'?3:4);
  if(width>=768)assert.ok(await page.locator('.sc-world-card').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().bottom<=innerHeight+1)),'worlds fit first fold');

  if(width<768)await page.locator('.sc-strip[data-world=toys]').click();else await page.locator('.sc-world-card:has(.sc-strip[data-world=toys]) .sc-enter').click();
  await page.locator('.sc-photo-drawer').waitFor();await page.locator('.sc-drawer-image').evaluate(e=>e.decode());
  assert.ok(await page.locator('.sc-drawer-image').evaluate(e=>getComputedStyle(e).objectFit==='contain'));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:path.join(out,series+'-drawer-'+width+'.png')});
  const gridBefore=await page.locator('.sc-grid').boundingBox();
  await page.locator('[data-photo=explore]').click();
  const gridAfter=await page.locator('.sc-grid').boundingBox();assert.equal(gridAfter.y,gridBefore.y);if(width>=768)assert.ok(gridAfter.x<gridBefore.x);
  const tab=await page.locator('.sc-photo-tab').boundingBox();assert.ok(tab.width>=(width<768?42:60)&&tab.height>=(width<768?50:60));
  assert.ok(await page.locator('.sc-photo-tab').isVisible());
  await page.screenshot({path:path.join(out,series+'-collapsed-'+width+'.png')});
  await page.locator('.sc-tabs [data-world=elemental]').click();assert.ok(!(await page.locator('.sc-photo-drawer').isVisible()));
  await page.locator('.sc-effect').first().click();
  assert.equal(await page.locator('.sc-effect[aria-pressed=true]').count(),1);
  await page.locator('.sc-photo-tab').click();await page.locator('[data-photo=change]').click();
  await page.locator('[data-photo=close-upload]').click();
  assert.equal((await page.evaluate(()=>window.LitenDiscoveryBridge.selected())).length,1);
  if(width===390){
   const old=await page.evaluate(()=>window.LitenDiscoveryBridge.photo());
   await page.locator('[data-photo=change]').click();
   const replacement=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();
   await(await replacement).setFiles(path.resolve('public/homepage/assets/splash/Portrait_3A.jpg'));
   await page.locator('.sc-upload-layer').waitFor({state:'hidden'});
   assert.notEqual(await page.evaluate(()=>window.LitenDiscoveryBridge.photo()),old);
   assert.ok(await page.locator('.sc-photo-drawer').isVisible());
   assert.equal((await page.evaluate(()=>window.LitenDiscoveryBridge.selected())).length,1);
  }
  assert.deepEqual(errors,[]);console.log('PASS photo '+series+' '+width+'x'+height);await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
