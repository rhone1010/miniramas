const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');const assert=require('node:assert/strict'),fs=require('node:fs');
const out='.temp/worlds-polish-2026-11-20';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});try{
for(const series of ['portraits','pets','groups'])for(const width of [1920,1660,1440,1280,1024,768,390]){
 const page=await browser.newPage({viewport:{width,height:width===1920?1080:width===390?844:900},reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:503,body:'{}'}));await page.goto('http://127.0.0.1:4261/'+series+'-simplified.next.html');await page.locator('#stage-c').waitFor();
 const cards=page.locator('.sc-world-card');assert.equal(await cards.count(),series==='groups'?3:4);
 if(width>=768){
 const layout=await cards.evaluateAll(cards=>cards.map(card=>{const r=card.getBoundingClientRect();return {fits:r.bottom<=innerHeight+1&&r.right<=innerWidth,round:getComputedStyle(card).borderRadius};}));assert.ok(layout.every(x=>x.fits&&x.round==='6px'));
 const strip=page.locator('.sc-strip[data-world=toys]');await strip.click();assert.equal(await strip.getAttribute('aria-pressed'),'true');assert.ok(await page.locator('.sc-index').isVisible());assert.ok(await page.locator('.sc-gallery').isHidden());
 const jump=page.locator('.sc-index-grid button').first();const id=await jump.getAttribute('data-effect');await jump.click();assert.ok(await page.locator('.sc-gallery').isVisible());assert.equal(await page.locator('.sc-located').getAttribute('data-effect'),id);
 await page.locator('#sc-back').click();await strip.dblclick();assert.ok(await page.locator('.sc-gallery').isVisible());await page.locator('#sc-back').click();
 await strip.focus();await page.keyboard.press('Enter');assert.ok(await page.locator('.sc-gallery').isHidden());const cue=page.locator('.sc-world-card:has(.sc-strip[data-world=toys]) .sc-enter');await cue.focus();await page.keyboard.press('Enter');assert.ok(await page.locator('.sc-gallery').isVisible());await page.locator('#sc-back').click();
 await page.locator('.sc-strip[data-world=elemental]').hover();
 if(width===1920){await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(350);assert.equal(await page.locator('.sc-strip[data-world=elemental] picture>img').evaluate(e=>getComputedStyle(e).transform),'matrix(1.03, 0, 0, 1.03, 0, 0)');await page.emulateMedia({reducedMotion:'reduce'});}
 assert.equal(await page.locator('.sc-instructions').innerText(),'Click to preview effects · Double-click to enter gallery');
 }else{await page.locator('.sc-strip[data-world=toys]').click();assert.ok(await page.locator('.sc-gallery').isVisible());await page.locator('#sc-back').click();}
 assert.ok(await page.locator('.sc-upload-layer').isHidden());assert.deepEqual(errors,[]);
 if(width===1920||width===390)await page.screenshot({path:out+'/'+series+'-'+width+'.jpg',quality:90});
 console.log('PASS',series,width);await page.close();
}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
