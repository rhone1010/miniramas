/* Stage B browser checks. Run against the local static preview server.
   No generation, authentication, purchase or production writes are performed.
   PLAYWRIGHT_MODULE and CHROMIUM_PATH select existing local test installations. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.HOMEPAGE_PREVIEW_URL || 'http://127.0.0.1:4261';
const out = process.env.HOMEPAGE_SCREENSHOTS || path.resolve('.temp/simplified-homepage-review');
const results = [];
const sizes = [[390,844],[430,932],[768,1024],[1024,768],[1440,900],[1920,1080]];
async function check(label, fn) { await fn(); results.push({label,passed:true}); console.log('PASS '+label); }
(async () => {
  fs.mkdirSync(out,{recursive:true});
  console.log('Launching local Chromium');
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,timeout:30000});
  try {
    const page = await browser.newPage();
    const errors = []; page.on('pageerror',e=>errors.push(e.message));
    console.log('Opening local homepage');
    await page.goto(base+'/homepage/simplified/index.next.html',{waitUntil:'domcontentloaded'});
    console.log('Dismissing cookie preferences');
    await page.getByRole('button',{name:'Reject Optional',exact:true}).first().click();
    await page.evaluate(()=>document.fonts.ready);
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      await page.reload(); await page.evaluate(()=>document.fonts.ready);
      // Explicitly pause using the public control for reproducible screenshots.
      await page.locator('#motion-toggle').click();
      await page.evaluate(()=>scrollTo(0,0)); await page.waitForTimeout(150);
      await check(`${width}x${height}: no horizontal page overflow`,async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true));
      await check(`${width}x${height}: all visible asset references decode`,async()=>{
        await page.evaluate(()=>Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode();})));
        assert.deepEqual(await page.evaluate(()=>[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src)),[]);
      });
      await check(`${width}x${height}: slider controls do not overlap primary navigation`,async()=>{
        const overlaps=await page.evaluate(()=>[...document.querySelectorAll('.hero-card')].flatMap(card=>{
          const a=card.querySelector('.card-action').getBoundingClientRect();
          return [...card.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return r.left<a.right&&r.right>a.left&&r.top<a.bottom&&r.bottom>a.top;}).map(b=>b.outerHTML);
        }));assert.deepEqual(overlaps,[]);
      });
      if(width<=600) await check(`${width}x${height}: CTAs below images, compact bottom toggle and centered transformation`,async()=>{
        assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.hero-card')].every(card=>card.querySelector('.card-action').getBoundingClientRect().top>=card.querySelector('.hero-visual').getBoundingClientRect().bottom)),true);
        assert.equal(await page.locator('#people-action').textContent(),'Transform People→');
        const geometry=await page.evaluate(()=>{
          const card=document.querySelector('.transformation-card').getBoundingClientRect(), controls=document.querySelector('.gallery-controls').getBoundingClientRect();
          const image=document.querySelector('.hero-visual').getBoundingClientRect(),toggle=document.querySelector('.people-toggle').getBoundingClientRect();
          return {center:(card.left+card.right)/2,viewport:innerWidth/2,below:controls.top>=card.bottom,toggleBottom:image.bottom-toggle.bottom};
        });
        assert.ok(Math.abs(geometry.center-geometry.viewport)<2);assert.equal(geometry.below,true);assert.ok(geometry.toggleBottom<12);
      });
      await page.screenshot({path:path.join(out,`homepage-${width}x${height}.jpg`),fullPage:true,quality:92});
      if(width<=1000) await check(`${width}x${height}: mobile menu and Help available`,async()=>{
        await page.getByRole('button',{name:'Menu',exact:true}).click();
        assert.equal(await page.locator('#litenDrawer').isVisible(),true);
        await page.getByRole('button',{name:'More',exact:false}).click();
        assert.equal(await page.getByRole('menuitem',{name:'Help & Support',exact:true}).isVisible(),true);
        await page.keyboard.press('Escape');await page.keyboard.press('Escape');
      });
    }
    await page.setViewportSize({width:390,height:844});
    await page.reload();await page.locator('#motion-toggle').click();await page.evaluate(()=>scrollTo(0,0));
    await check('Hero sliders remain manual, do not navigate, and retain independent series positions',async()=>{
      const before=await page.locator('#people-art').getAttribute('src');
      await page.waitForTimeout(1200);assert.equal(await page.locator('#people-art').getAttribute('src'),before);
      await page.getByRole('button',{name:'Next people artwork',exact:true}).click();
      const next=await page.locator('#people-art').getAttribute('src');assert.notEqual(next,before);
      await page.locator('[data-series="groups"]').click();assert.equal(await page.locator('#people-action').getAttribute('href'),'/groups');
      const group=await page.locator('#people-art').getAttribute('src');
      await page.getByRole('button',{name:'Next people artwork',exact:true}).click();
      const groupNext=await page.locator('#people-art').getAttribute('src');assert.notEqual(groupNext,group);
      await page.locator('[data-series="portraits"]').click();assert.equal(await page.locator('#people-art').getAttribute('src'),next);
      await page.locator('[data-series="groups"]').click();assert.equal(await page.locator('#people-art').getAttribute('src'),groupNext);
      await page.getByRole('button',{name:'Next pet artwork',exact:true}).click();assert.equal(await page.locator('#people-art').getAttribute('src'),groupNext);
      assert.equal(page.url(),base+'/homepage/simplified/index.next.html');
    });
    await check('All four world selectors preserve intent; Ages Past excludes Groups only',async()=>{
      for(const world of ['artists-studio','elemental','toys','ages-past']){
        await page.locator(`[data-world="${world}"]`).click();
        assert.equal(await page.locator('#world-picker').isVisible(),true);
        assert.equal(await page.locator('[data-world-series="groups"]').isVisible(),world!=='ages-past');
        for(const series of ['portraits','pets']) assert.equal(await page.locator(`[data-world-series="${series}"]`).getAttribute('href'),`/${series}?creativeWorld=${world}`);
        await page.getByRole('button',{name:'← Back',exact:true}).click();
        assert.equal(await page.locator(`[data-world="${world}"]`).evaluate(e=>e===document.activeElement),true);
      }
    });
    await check('Mobile transformation carousel advances',async()=>{
      await page.locator('#gallery-next').click();await page.waitForTimeout(650);
      assert.ok(await page.locator('#transformation-gallery').evaluate(e=>e.scrollLeft)>100);
    });
    await check('Mobile photo flips after two seconds and advances three seconds later',async()=>{
      await page.reload();await page.locator('#transformation-gallery').scrollIntoViewIfNeeded();
      const first=page.locator('.transformation-card').first();
      assert.match(await first.getAttribute('aria-label'),/photograph/);
      await page.waitForTimeout(2200);assert.match(await first.getAttribute('aria-label'),/artwork/);
      assert.ok(await page.locator('#transformation-gallery').evaluate(e=>e.scrollLeft)<2);
      await page.waitForTimeout(3300);assert.ok(await page.locator('#transformation-gallery').evaluate(e=>e.scrollLeft)>300);
      assert.match(await page.locator('.transformation-card').nth(1).getAttribute('aria-label'),/photograph/);
      await page.locator('#motion-toggle').click();const offset=await page.locator('#transformation-gallery').evaluate(e=>e.scrollLeft);
      await page.waitForTimeout(5100);assert.equal(await page.locator('#transformation-gallery').evaluate(e=>e.scrollLeft),offset);
      assert.equal(await page.locator('#motion-toggle').getAttribute('aria-label'),'Play transformations');
    });
    await check('Leather is visible on masthead and dark sections without a hiding gradient',async()=>{
      assert.equal(await page.locator('.liten-masthead,.dark-section').evaluateAll(elements=>elements.every(e=>{const b=getComputedStyle(e).backgroundImage;return b.includes('liten-oxblood-leather-seamless.jpg')&&!b.includes('gradient')})),true);
    });
    await page.setViewportSize({width:1440,height:900});await page.reload();
    await page.locator('#transformation-gallery').scrollIntoViewIfNeeded();
    await check('Exactly six approved source/output pairs',async()=>{
      assert.equal(await page.locator('.transformation-card').count(),6);
      assert.deepEqual(await page.locator('.transformation-card .front').evaluateAll(imgs=>imgs.map(i=>i.src.split('/').pop())),['Portrait_2A.jpg','Portrait_3A.jpg','Pets_1A.jpg','Pets_3A.jpg','group-master-a.jpg','Group_5A.jpg']);
    });
    await check('Manual flip is immediate; this card pauses five seconds while others continue',async()=>{
      const card=page.locator('.transformation-card').first(),other=page.locator('.transformation-card').nth(1);
      const initial=await card.getAttribute('aria-label');const otherInitial=await other.getAttribute('aria-label');
      await card.click();const manual=await card.getAttribute('aria-label');assert.notEqual(manual,initial);
      await page.waitForTimeout(4600);assert.equal(await card.getAttribute('aria-label'),manual);
      await page.waitForTimeout(550);assert.notEqual(await card.getAttribute('aria-label'),manual);
      assert.notEqual(await other.getAttribute('aria-label'),otherInitial);
    });
    await check('Global pause stops automatic flips',async()=>{
      await page.locator('#motion-toggle').click();const labels=await page.locator('.transformation-card').evaluateAll(a=>a.map(e=>e.getAttribute('aria-label')));
      await page.waitForTimeout(7000);assert.deepEqual(await page.locator('.transformation-card').evaluateAll(a=>a.map(e=>e.getAttribute('aria-label'))),labels);
    });
    await check('Reduced motion defaults to paused, manual flipping still works',async()=>{
      await page.emulateMedia({reducedMotion:'reduce'});await page.reload();
      assert.equal(await page.locator('#motion-toggle').getAttribute('aria-label'),'Play transformations');
      const card=page.locator('.transformation-card').first();const before=await card.getAttribute('aria-label');await card.click();assert.notEqual(await card.getAttribute('aria-label'),before);
      assert.equal(await card.locator('.flipper').evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
    });
    await check('No uncaught frontend JavaScript errors',async()=>assert.deepEqual(errors,[]));
    fs.writeFileSync(path.join(out,'browser-results.json'),JSON.stringify({results,scope:'Local static browser verification only. Authentication and generation not exercised; Stage C is not implemented.'},null,2));
    console.log(`${results.length} browser checks passed. Screenshots: ${out}`);
  } finally { await browser.close(); }
})().catch(error=>{fs.writeFileSync(path.join(out,'browser-failure.txt'),String(error.stack));console.error(error);process.exitCode=1;});
