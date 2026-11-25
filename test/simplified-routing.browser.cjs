const {chromium}=require('E:/Dev/_recovery-staging/rail-verify/node_modules/playwright-core');
const assert=require('node:assert/strict'),fs=require('fs');
const base=process.env.REVIEW_BASE||'http://127.0.0.1:4261';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Users/richh/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe'});try{
for(const width of (process.env.REVIEW_WIDTHS||'1920,390').split(',').map(Number))for(const series of (process.env.REVIEW_SERIES||'portraits,pets,groups').split(',')){
 const context=await browser.newContext({viewport:{width,height:width===1920?1080:844},reducedMotion:'reduce'}),page=await context.newPage();let crafted=null;
 if(process.env.REVIEW_COOKIE_JAR){const cookies=fs.readFileSync(process.env.REVIEW_COOKIE_JAR,'utf8').split(/\r?\n/).filter(line=>line&&!line.startsWith('# ')).map(line=>line.replace(/^#HttpOnly_/,'' ).split('\t')).filter(fields=>fields.length===7).map(fields=>({name:fields[5],value:fields[6],url:base}));await context.addCookies(cookies);}
 await page.addInitScript(()=>{window.legacyFrames=[];function frame(){if(document.body){const rootVisible=getComputedStyle(document.body).visibility==='visible';const old=[...document.querySelectorAll('#optPickForMe,#curPick4Btn')].some(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible');if(rootVisible&&old)window.legacyFrames.push(location.pathname);}requestAnimationFrame(frame)}requestAnimationFrame(frame)});
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let data={};
 if(path.endsWith('/auth/me'))data={user:{id:'route-fixture',email:'test@example.invalid'}};
 else if(path.endsWith('/analyze'))data={ok:true,subject:series==='pets'?'pet':'man',gender:'male',age_group:'adult',subject_count:series==='groups'?3:1,advisories:[]};
 else if(path.endsWith('/runtime-config'))data={freeBetaMode:true};
 else if(path==='/api/v1/portfolios'&&route.request().method()==='POST'){crafted=route.request().postDataJSON();data={beta:true,portfolioId:'routing-fixture'};}
 else if(path==='/api/v1/portfolios')data={portfolios:[]};
 else if(path.includes('/discovery/sessions'))data={session:{sessionId:'route-fixture'}};
 else if(path.endsWith('/skus'))data={skus:[{kind:'groups',count:1,priceCents:299,sku:'one',active:true}]};
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.route('**/simplified/native-gallery.next.js',async r=>{await new Promise(resolve=>setTimeout(resolve,500));await r.continue()});
 await page.goto(base+'/homepage-semicircle.next.html');await page.waitForFunction(()=>!document.documentElement.classList.contains('simplified-booting'));
 await page.getByRole('button',{name:'Reject Optional',exact:true}).click();await page.locator('.liten-masthead .masthead__brand').waitFor();assert.equal(await page.locator('.liten-masthead .masthead__brand').getAttribute('href'),'/homepage-semicircle.next.html');
 if(width===1920)await page.locator('.semicircle-link-'+series).click();else{await page.locator('#litenMenuBtn').click();await page.locator('.liten-masthead .mh-series-btn').filter({hasText:'Create'}).click();await page.locator('#liten-menu-0 a').filter({hasText:new RegExp('^'+series+'$','i')}).click();}
 await page.waitForURL('**/'+series+'-simplified.next.html');await page.locator('.sc-worlds').waitFor();assert.deepEqual(await page.evaluate(()=>legacyFrames),[]);
 const world=page.locator('.sc-strip[data-world=toys]');await world.click();await page.waitForTimeout(1100);await world.click();await page.waitForURL('**/*gallery=1*');await page.waitForFunction(()=>!document.documentElement.classList.contains('simplified-booting'));assert.deepEqual(await page.evaluate(()=>legacyFrames),[]);
 if(width<768){const open=page.locator('.phone-curator');if(await open.isVisible())await open.click();}
 const chooser=page.waitForEvent('filechooser');await page.locator('[data-photo=browse]').click();await(await chooser).setFiles('public/homepage/assets/splash/'+(series==='pets'?'Pets_1A.jpg':series==='groups'?'group-master-a.jpg':'Portrait_2A.jpg'));await page.waitForFunction(()=>LitenDiscoveryBridge.photoReady());
 if(width<768){await page.keyboard.press('Escape');if(await page.locator('body.rail-open #mcurClose').count())await page.locator('#mcurClose').click();}
 if(series==='groups'){const id=await page.evaluate(()=>LitenDiscoveryBridge.registry.effects.find(e=>e.body==='live').id);await page.locator('#effectFloor [data-effect-id="'+id+'"]').click();}else await page.locator('#stageScroll .card:visible').first().click();
 await page.waitForFunction(()=>LitenDiscoveryBridge.selected().length===1);const selected=await page.evaluate(()=>LitenDiscoveryBridge.selected()[0]);
 await page.locator(width<768?'.phone-forward':'.native-continue').click();await page.waitForFunction(()=>document.querySelector('#aspectView.active')||document.body.classList.contains('groups-shapes'));
 await page.locator('.aspect-opt:visible:not(:disabled)').first().click();assert.equal(await page.evaluate(()=>LitenDiscoveryBridge.selected()[0]),selected);
 await page.locator('.revision-shape-header .revision-back').click();await page.waitForFunction(()=>!document.body.classList.contains('is-format')&&!document.body.classList.contains('groups-shapes'));assert.equal(await page.evaluate(()=>LitenDiscoveryBridge.selected()[0]),selected);
 if(width===1920){await page.locator('.native-back').click();await page.waitForURL('**/*worlds=1*');await page.waitForTimeout(1200);assert.ok(await page.locator('.sc-worlds').isVisible());assert(!page.url().includes('gallery='));await page.locator('.sc-strip[data-world=toys]').click();await page.locator('.sc-strip[data-world=toys]').click();await page.waitForURL('**/*gallery=1*');await page.waitForFunction(()=>LitenDiscoveryBridge.photoReady());assert.equal(await page.evaluate(()=>LitenDiscoveryBridge.selected()[0]),selected);}
 await page.locator(width<768?'.phone-forward':'.native-continue').click();await page.waitForFunction(()=>document.querySelector('#aspectView.active')||document.body.classList.contains('groups-shapes'));await page.locator('.aspect-opt:visible:not(:disabled)').first().click();
 await page.locator(width===1920?'#groupsShapeCraft':'.phone-forward').click();await page.waitForURL('**/collection-simplified.next.html?from='+series,{timeout:15000}).catch(async e=>{console.log('CRAFT DEBUG',crafted,await page.evaluate(()=>({classes:document.body.className,buttons:[...document.querySelectorAll('.rail-go,#btnCraft,#groupsShapeCraft,.phone-forward')].map(e=>({id:e.id,class:e.className,text:e.textContent,disabled:e.disabled,visible:e.getClientRects().length})),selected:LitenDiscoveryBridge.selected(),ready:LitenDiscoveryBridge.photoReady(),shape:LitenDiscoveryBridge.shapeChosen()})));throw e;});assert.equal(crafted?.series,series);
 await page.locator('.liten-masthead').waitFor();assert.equal(await page.locator('.liten-masthead .masthead__brand').getAttribute('href'),'/homepage-semicircle.next.html');
 if(width<768)await page.locator('#litenMenuBtn').click();await page.locator('.liten-masthead .mh-series-btn').filter({hasText:'Create'}).click();assert.equal(await page.locator('#liten-menu-0 a').filter({hasText:/^Portraits$/}).getAttribute('href'),'/portraits-simplified.next.html');
 await page.locator('.liten-masthead .masthead__brand').click();await page.waitForURL('**/homepage-semicircle.next.html');
 console.log('PASS',series,width,'homepage -> Worlds -> gallery -> upload -> selection -> shape -> Collection -> homepage, no legacy flash');await context.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
