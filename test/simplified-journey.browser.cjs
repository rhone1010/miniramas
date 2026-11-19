/* Contract fixtures only: no real accounts, generation, or backend writes. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
 try { for(const series of ['portraits','pets','groups']) {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.on('pageerror',e=>console.error(series+': '+e.message));
  const requests=[];
  await page.route('**/api/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   let body={},status=200;
   if(path==='/api/v1/auth/me')body={user:{id:'local-contract-fixture',email:'fixture@example.invalid'}};
   else if(path.endsWith('/analyze'))body={ok:true,subject:series==='pets'?'pet':'man',age_group:'adult',subject_count:series==='groups'?3:1,advisories:[]};
   else if(path.endsWith('/discovery/sessions'))body={session:{sessionId:'journey-fixture'}};
   else if(path==='/api/v1/runtime-config')body={freeBetaMode:true};
   else if(path==='/api/v1/skus')body={skus:[{id:'fixture',kind:'groups',count:1,active:true,priceCents:100,currency:'usd'}]};
   else if(path==='/api/v1/portfolios' && req.method()==='POST') {
    requests.push(req.postDataJSON());body={beta:true,portfolioId:'local-fixture-portfolio'};
   } else {status=503;body={error:'Isolated contract fixture'};}
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  });
  await page.goto('http://127.0.0.1:4261/'+series+'-simplified.next.html');
  await page.waitForLoadState('networkidle');
  const reject=page.getByRole('button',{name:'Reject Optional',exact:true});if(await reject.count())await reject.click();
  await page.locator('.sc-strip[data-world=toys]').click();
  await page.locator('.sc-effect').first().click();await page.locator('.sc-select').click();
  const chooser=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();
  await(await chooser).setFiles(require('node:path').resolve('public/homepage/assets/splash/Portrait_2A.jpg'));
  await page.locator('.sc-upload-layer').waitFor({state:'hidden'});
  await page.locator('[data-photo=explore]').click();
  await page.locator('.sc-effect img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  await page.locator('.sc-effect').first().click();
  await page.locator('.sc-select').click({timeout:5000});
  const selected=await page.evaluate(()=>window.LitenDiscoveryBridge.selected()[0]);
  await page.locator('#sc-continue').click();
  await page.locator('#aspectRow .aspect-opt:not(:disabled)').first().click();
  await page.locator('#sc-continue').click();
  await page.waitForURL('**/collection-simplified.next.html?from='+series);
  assert.equal(requests.length,1);assert.equal(requests[0].series,series);
  assert.equal(requests[0].beta,true);assert.equal(requests[0].selectedEffectIds.length,1);
  // Native Portraits variant resolution is retained; never replace with a tile ID here.
  assert.ok(requests[0].selectedEffectIds[0]);assert.ok(selected);
  await page.locator('.mc-mobile-back').click();
  await page.waitForURL('**/'+series+'-simplified.next.html');
  console.log('PASS '+series+': native beta request and collection return (fixtures)');
  await page.close();
 }} finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
