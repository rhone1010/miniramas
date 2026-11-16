/* Local presentation regression. Photo/error/safety fixtures exercise UI states;
   they do not claim authenticated upload, generation, or backend verification. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve('.temp/stage-c-worlds');
const results = [];
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  try {
    for (const series of ['portraits', 'pets', 'groups']) {
      for (const [width, height] of [[1920,1080],[1440,900],[1280,800],[1024,768],[768,1024],[430,932],[390,844]]) {
        const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
        const errors = []; page.on('pageerror', error => errors.push(error.message));
        await page.goto((process.env.WORLDS_PREVIEW_URL || 'http://127.0.0.1:4261') + '/' + series + '-simplified.next.html', { waitUntil: 'domcontentloaded' });
        const reject = page.getByRole('button', { name: 'Reject Optional', exact: true });
        if (await reject.count()) await reject.first().click();
        await page.locator('#stage-c').waitFor(); await page.evaluate(() => document.fonts.ready);
        // Presentation fixture: native upload/validation is covered by simplified-photo.browser.cjs.
        await page.evaluate(async () => {
          const blob = await (await fetch('/homepage/assets/splash/Portrait_2A.jpg')).blob();
          const source = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
          if (window.LitenDiscoverySeries === 'groups') { Object.assign(window.__SRC,{dataUrl:source,b64:source.split(',')[1],subjectCount:3,analyze:{subject_count:3}}); document.getElementById('cur').dataset.state='ready'; }
          else { window.uploadedPhotoDataUrl=source;window.SRC_B64=source.split(',')[1];window.UPLOAD_STATE='ready'; }
        });
        await page.locator('.sc-upload-layer').waitFor({state:'hidden'});
        if (width < 768) await page.locator('.sc-strip[data-world="toys"]').click();
        else await page.locator('.sc-world-card:has(.sc-strip[data-world="toys"]) .sc-enter').click();
        await page.locator('[data-photo=explore]').click();
        await page.locator('.sc-effect img').evaluateAll(images => Promise.all(images.map(image => { image.loading="eager"; return image.decode(); })));
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.locator('.sc-action output').textContent(), 'Choose an effect first');
        assert.ok(await page.locator('#sc-continue').isDisabled());
        assert.equal(await page.locator('.sc-collection .sc-tabs').count(),0);
        assert.equal(await page.locator('.sc-effect .sc-brush').count(),await page.locator('.sc-effect').count());
        const layout = await page.evaluate(() => {
          const grid = document.querySelector('.sc-grid'), header = document.querySelector('.sc-collection');
          const cards = [...grid.children];
          const tabs = [...document.querySelectorAll('.sc-tabs button')].filter(tab => getComputedStyle(tab).display !== 'none').sort((a,b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
            hasScrollUI: !!document.querySelector('.sc-pips,.sc-scroll,.sc-scroll-track'),
            responsiveAspect: cards.every(card => Math.abs(card.querySelector('img').getBoundingClientRect().width / card.querySelector('img').getBoundingClientRect().height - (innerWidth > 1024 ? 4/3 : innerWidth < 768 ? .75 : 1)) < .001),
            order: tabs.map(tab => tab.dataset.world),
            tabs: tabs.every(tab => getComputedStyle(tab).borderTopWidth === '1px'),
            glow: getComputedStyle(document.querySelector('.sc-tabs [aria-pressed=true] img')).filter === 'none',
            tiles: cards.every(card => {
              const style = getComputedStyle(card), image = card.querySelector('img'), title = card.querySelector('span');
              return style.borderRadius === '0px' && style.borderTopWidth === '0px' && getComputedStyle(image).borderRadius === '0px' && getComputedStyle(title).position === 'absolute' && getComputedStyle(title).textAlign === (innerWidth>1024?'left':'center') && Math.abs(title.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom) < 1;
            }),
            footerRadius: getComputedStyle(document.querySelector('#sc-continue')).borderRadius,
            centered: Math.abs(document.querySelector('#sc-continue').getBoundingClientRect().left + document.querySelector('#sc-continue').getBoundingClientRect().width / 2 - innerWidth / 2) < 1,
            titleFits: [...header.querySelectorAll('h2,button')].every(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth)
          };
        });
        assert.equal(layout.overflow, false); assert.equal(layout.columns, width >= 1024 ? 4 : width >= 768 ? 3 : 2);
        assert.ok(layout.hasScrollUI); assert.ok(layout.responsiveAspect);
        assert.deepEqual(layout.order, (series === 'groups' ? ['toys','elemental','artists-studio'] : ['toys','elemental','ages-past','artists-studio']));
        for (const key of ['tabs','glow','tiles','centered','titleFits']) assert.ok(layout[key], key + ' ' + series + ' ' + width);
        assert.equal(layout.footerRadius, '5px');
        if (width <= 1024) {
          const compact = await page.evaluate(() => {
            const header = document.querySelector('.sc-collection'), title = header.querySelector('h2'), tabs = document.querySelector('.sc-tabs');
            const grid = getComputedStyle(document.querySelector('.sc-grid'));
            return {
              title: title.innerText,
              inline: Math.abs(title.getBoundingClientRect().top + title.getBoundingClientRect().height / 2 - tabs.getBoundingClientRect().top - tabs.getBoundingClientRect().height / 2) < 1,
              iconsOnly: [...tabs.querySelectorAll('span')].every(label => getComputedStyle(label).display === 'none'),
              back: document.querySelector('#sc-back').innerText,
              font: getComputedStyle(document.querySelector('.sc-effect span')).fontFamily,
              fontSize: getComputedStyle(document.querySelector('.sc-effect span')).fontSize,
              gap: grid.gap, left: grid.paddingLeft, right: grid.paddingRight
            };
          });
          assert.equal(compact.title, 'Toys'); assert.ok(await page.locator('.sc-photo-tab-row .sc-tabs').isVisible()); assert.ok(compact.iconsOnly);
          assert.equal(compact.back, '◀'); assert.ok(compact.font.includes('Century Gothic')); assert.equal(compact.fontSize, '16px');
          if (width < 768) { assert.equal(compact.gap, '5px'); assert.equal(compact.left, '10px'); assert.equal(compact.right, '10px'); }
        }
        await page.screenshot({ path: path.join(output, series + '-final-gallery-' + width + 'x' + height + '.png') });
        await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
        assert.ok(await page.locator('.sc-effect').last().evaluate(card => card.getBoundingClientRect().bottom <= document.querySelector('.sc-action').getBoundingClientRect().top + 1));
        await page.evaluate(() => { scrollTo({ top: 0, behavior: 'instant' }); document.activeElement?.blur(); });
        const canScroll = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
        if(width>1024 && await page.locator('.sc-pips button').count()>1){
          await page.locator('.sc-pips button').last().click();await page.waitForFunction(()=>scrollY>0);
          await page.waitForFunction(()=>Number(document.querySelector('.sc-scroll-track').getAttribute('aria-valuenow'))>0);
          await page.locator('.sc-pips button').first().click();
        }
        await page.keyboard.press('PageDown');
        if (canScroll) await page.waitForFunction(() => scrollY > 0);
        await page.locator('.sc-effect').first().click();
        await page.locator('.sc-select').waitFor({ state: 'visible' });
        await page.waitForFunction(() => !document.querySelector('.sc-select').disabled);
        assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), []);
        await page.keyboard.press('Escape');
        for (const index of [0, 1]) {
          const card = page.locator('.sc-effect').nth(index); await card.focus(); await page.keyboard.press('Enter'); await page.locator('.sc-select').click();
          await page.waitForFunction(() => !document.querySelector('#sc-continue').disabled);
          assert.equal(await page.locator('.sc-effect[aria-pressed=true]').count(), 1);
          assert.equal(await card.getAttribute('aria-pressed'), 'true');
          assert.equal(await card.locator('.sc-paint-splash').evaluate(e=>getComputedStyle(e).display),'block');
          assert.equal(await card.evaluate(e=>getComputedStyle(e).outlineWidth),'2px');
          assert.equal(await page.locator('.sc-action output').textContent(), 'Selected: ' + (await card.getAttribute('aria-label')));
        }
        await page.locator('#sc-continue').click();
        assert.ok(await page.locator('#stage-c').evaluate(e => e.classList.contains('sc-in-shape')));
        assert.ok(await page.locator('#sc-continue').isDisabled());
        assert.equal(await page.locator('#aspectRow [aria-checked=true]').count(), 0);
        await page.locator('#aspectRow .aspect-opt:not(:disabled)').first().click();
        await page.waitForFunction(() => !document.querySelector('#sc-continue').disabled);
        assert.equal(await page.locator('#aspectRow [aria-checked=true]').count(), 1);
        assert.ok(await page.locator('#aspectRow .is-chosen').evaluate(e => getComputedStyle(e).borderTopWidth === '3px' && getComputedStyle(e,'::after').display === 'none'));
        await page.waitForFunction(() => getComputedStyle(document.querySelector('#aspectRow .is-chosen')).borderTopColor === 'rgb(84, 28, 35)');
        await page.locator('#aspectRow img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
        if(width>1024){
          const shapeLayout=await page.evaluate(()=>{const stage=document.querySelector('#stage-c'),panel=stage.querySelector('#aspectView,#groupsShapes');const r=panel.getBoundingClientRect(),s=stage.getBoundingClientRect();return {delta:Math.abs((r.top+r.bottom)/2-(s.top+s.bottom-parseFloat(getComputedStyle(stage).paddingBottom))/2),color:getComputedStyle(panel.querySelector('.aspect-gallery__title')).color};});
          assert.ok(shapeLayout.delta<2,'Shape vertically centered');assert.equal(shapeLayout.color,'rgb(243, 237, 225)');
        }
        await page.screenshot({path:path.join(output,series+'-shape-'+width+'x'+height+'.png')});
        await page.locator('#sc-continue').click();
        await page.locator('#signinModal.is-open').waitFor();
        await page.locator('#signinX').click();
        await page.waitForFunction(() => !document.querySelector('#sc-continue').hasAttribute('aria-busy'));
        if (width === 390 && series !== 'groups') {
          // Authenticated UI fixture against the static server's deliberate 503.
          // Verify the native failure is visible and the same action can retry.
          await page.evaluate(() => { window.ME = {id:'local-ui-fixture'}; });
          await page.locator('#sc-continue').click();
          await page.locator('.sc-action #checkoutError').waitFor();
          assert.ok(await page.locator('#sc-continue').isEnabled());
          await page.evaluate(() => { window.ME = null; });
        }
        await page.locator('#stage-c .revision-back').click();
        assert.ok(await page.locator('.sc-gallery').isVisible());
        // Existing safety rejection must not close the preview or replace selection.
        const before = await page.evaluate(() => window.LitenDiscoveryBridge.selected());
        await page.evaluate(() => { window.__originalSelect = window.LitenDiscoveryBridge.select; window.LitenDiscoveryBridge.select = () => false; });
        await page.locator('.sc-effect').first().click(); await page.locator('.sc-select').click();
        assert.ok(await page.locator('.sc-preview').isVisible());
        assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), before);
        await page.locator('.sc-close').click(); await page.evaluate(() => { window.LitenDiscoveryBridge.select = window.__originalSelect; });
        assert.equal(await page.evaluate(() => window.LitenDiscoveryBridge.select('__unavailable_effect__')), false);
        // Broken preview fixture uses a genuine local 404, not a production request.
        await page.evaluate(() => { window.__originalPreview = window.LitenDiscoveryBridge.preview; window.LitenDiscoveryBridge.preview = (id, large) => large ? '/__missing_stage_c_preview__.jpg' : window.__originalPreview(id, large); });
        await page.locator('.sc-effect').first().click();
        await page.waitForFunction(() => document.querySelector('.sc-preview [role=status]').textContent === 'Preview unavailable. Please try again.');
        assert.ok(await page.locator('.sc-select').isDisabled()); await page.keyboard.press('Escape');
        await page.evaluate(() => { window.LitenDiscoveryBridge.preview = window.__originalPreview; });
        // Invalid photo disables continuation without deleting the existing selection.
        await page.evaluate(() => {
          if (window.LitenDiscoverySeries === 'groups') window.__SRC.dataUrl = 'data:image/png;base64,invalid';
          else window.uploadedPhotoDataUrl = 'data:image/png;base64,invalid';
        });
        await page.locator('.sc-tabs button[data-world="elemental"]').click();
        assert.ok(await page.locator('#sc-continue').isDisabled());
        assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), before);
        assert.deepEqual(errors, []);
        results.push({ series, width, height, passed: true });
        console.log('PASS final gallery states ' + series + ' ' + width + 'x' + height);
        await page.close();
      }
    }
  } finally {
    await browser.close(); fs.writeFileSync(path.join(output, 'final-gallery-results.json'), JSON.stringify(results, null, 2));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
