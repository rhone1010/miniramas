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
        if (width < 768) await page.locator('.sc-strip[data-world="toys"]').click();
        else await page.locator('.sc-world-card:has(.sc-strip[data-world="toys"]) .sc-enter').click();
        await page.locator('.sc-effect img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
        assert.equal(await page.locator('.sc-action output').textContent(), 'CHOOSE AN EFFECT FIRST');
        assert.ok(await page.locator('#sc-continue').isDisabled());
        const layout = await page.evaluate(() => {
          const grid = document.querySelector('.sc-grid'), header = document.querySelector('.sc-collection');
          const cards = [...grid.children], footer = document.querySelector('.sc-action');
          const top = header.getBoundingClientRect().bottom;
          const rows = [...new Set(cards.map(card => Math.round(card.getBoundingClientRect().top + scrollY)))];
          const gap = parseFloat(getComputedStyle(grid).rowGap), cardHeight = cards[0].getBoundingClientRect().height;
          const step = Math.max(1, Math.floor((innerHeight - top - footer.getBoundingClientRect().height + gap) / (cardHeight + gap)));
          const maximum = document.documentElement.scrollHeight - innerHeight;
          const expectedPips = new Set(rows.filter((_, index) => index % step === 0).map(y => Math.max(0, Math.min(maximum, y - top)))).size;
          const tabs = [...document.querySelectorAll('.sc-tabs button')].sort((a,b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
            expectedPips, actualPips: document.querySelectorAll('.sc-pips button').length,
            order: tabs.map(tab => tab.dataset.world),
            tabs: tabs.every(tab => getComputedStyle(tab).borderTopWidth === '0px' && getComputedStyle(tab).backgroundColor === 'rgba(0, 0, 0, 0)'),
            glow: getComputedStyle(document.querySelector('.sc-tabs [aria-pressed=true] img')).filter.includes('drop-shadow'),
            tiles: cards.every(card => {
              const style = getComputedStyle(card), image = card.querySelector('img'), title = card.querySelector('span');
              return style.borderRadius === '0px' && style.borderTopWidth === '0px' && getComputedStyle(image).borderRadius === '0px' && getComputedStyle(title).position === 'absolute' && getComputedStyle(title).textAlign === 'left' && Math.abs(title.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom) < 1;
            }),
            footerRadius: getComputedStyle(document.querySelector('#sc-continue')).borderRadius,
            centered: Math.abs(document.querySelector('#sc-continue').getBoundingClientRect().left + document.querySelector('#sc-continue').getBoundingClientRect().width / 2 - innerWidth / 2) < 1,
            railClear: cards.every(card => card.getBoundingClientRect().right <= document.querySelector('.sc-scroll').getBoundingClientRect().left + .5),
            titleFits: [...header.querySelectorAll('h2,button')].every(e => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth)
          };
        });
        assert.equal(layout.overflow, false); assert.equal(layout.columns, width >= 1024 ? 4 : width >= 768 ? 3 : 2);
        assert.equal(layout.expectedPips, layout.actualPips); assert.ok(layout.actualPips > 0);
        assert.deepEqual(layout.order, series === 'groups' ? ['toys','elemental','artists-studio'] : ['toys','elemental','ages-past','artists-studio']);
        for (const key of ['tabs','glow','tiles','centered','railClear','titleFits']) assert.ok(layout[key], key + ' ' + series + ' ' + width);
        assert.equal(layout.footerRadius, '5px');
        if (width <= 1024) {
          const compact = await page.evaluate(() => {
            const header = document.querySelector('.sc-collection'), title = header.querySelector('h2'), tabs = header.querySelector('.sc-tabs');
            const grid = getComputedStyle(document.querySelector('.sc-grid'));
            return {
              title: title.innerText,
              inline: Math.abs(title.getBoundingClientRect().top + title.getBoundingClientRect().height / 2 - tabs.getBoundingClientRect().top - tabs.getBoundingClientRect().height / 2) < 1,
              iconsOnly: [...tabs.querySelectorAll('span')].every(label => getComputedStyle(label).display === 'none'),
              back: document.querySelector('#sc-back').innerText,
              font: getComputedStyle(document.querySelector('.sc-effect span')).fontFamily,
              fontSize: getComputedStyle(document.querySelector('.sc-effect span')).fontSize,
              gap: grid.gap, left: grid.paddingLeft, right: grid.paddingRight,
              track: getComputedStyle(document.querySelector('.sc-scroll-track')).display,
              rail: document.querySelector('.sc-scroll').getBoundingClientRect().width
            };
          });
          assert.equal(compact.title, 'Toys'); assert.ok(compact.inline); assert.ok(compact.iconsOnly);
          assert.equal(compact.back, '◀'); assert.ok(compact.font.includes('Arial')); assert.equal(compact.fontSize, '16px');
          if (width < 768) { assert.equal(compact.gap, '5px'); assert.equal(compact.left, '10px'); assert.equal(compact.right, '10px'); assert.equal(compact.track, 'none'); assert.equal(compact.rail, 10); }
        }
        await page.screenshot({ path: path.join(output, series + '-final-gallery-' + width + 'x' + height + '.png') });
        await page.locator('.sc-pips button').last().focus(); await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.querySelector('.sc-pips button:last-child').getAttribute('aria-current') === 'true');
        const canScroll = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
        await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
        await page.waitForFunction(expected => document.querySelector('.sc-scroll-track').getAttribute('aria-valuenow') === expected, canScroll ? '100' : '0');
        assert.ok(await page.locator('.sc-effect').last().evaluate(card => card.getBoundingClientRect().bottom <= document.querySelector('.sc-action').getBoundingClientRect().top + 1));
        await page.locator('.sc-pips button').first().click();
        await page.waitForFunction(() => document.querySelector('.sc-pips button').getAttribute('aria-current') === 'true');
        await page.keyboard.press('PageDown');
        if (canScroll) await page.waitForFunction(() => Number(document.querySelector('.sc-scroll-track').getAttribute('aria-valuenow')) > 0);
        await page.locator('.sc-effect').first().click();
        await page.locator('.sc-select').waitFor({ state: 'visible' });
        await page.waitForFunction(() => !document.querySelector('.sc-select').disabled);
        assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), []);
        await page.keyboard.press('Escape');
        // Native in-memory photo fixture; no upload API is invoked.
        await page.evaluate(async () => {
          const blob = await (await fetch(document.querySelector('.sc-effect img').src)).blob();
          const source = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
          if (window.LitenDiscoverySeries === 'groups') { window.__SRC.dataUrl = source; document.getElementById('cur').dataset.state = 'ready'; }
          else window.uploadedPhotoDataUrl = source;
        });
        for (const index of [0, 1]) {
          const card = page.locator('.sc-effect').nth(index); await card.click(); await page.locator('.sc-select').click();
          await page.waitForFunction(() => !document.querySelector('#sc-continue').disabled);
          assert.equal(await page.locator('.sc-effect[aria-pressed=true]').count(), 1);
          assert.equal(await card.getAttribute('aria-pressed'), 'true');
          assert.equal(await page.locator('.sc-action output').textContent(), 'SELECTED: ' + (await card.getAttribute('aria-label')).toUpperCase());
        }
        await page.locator('#sc-continue').click(); assert.equal(await page.locator('#sc-continue').getAttribute('aria-busy'), 'true');
        assert.ok(await page.locator('.sc-checkpoint').isVisible()); await page.locator('.sc-checkpoint button').click();
        await page.waitForFunction(() => !document.querySelector('#sc-continue').hasAttribute('aria-busy'));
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
        results.push({ series, width, height, passed: true, pips: layout.actualPips });
        console.log('PASS final gallery states ' + series + ' ' + width + 'x' + height);
        await page.close();
      }
    }
  } finally {
    await browser.close(); fs.writeFileSync(path.join(output, 'final-gallery-results.json'), JSON.stringify(results, null, 2));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
