/* Real Chromium interaction checks on local isolated pages. No network mock is
   used. Selection checks explicitly seed existing in-memory photo state; they do
   NOT verify upload/analyze/authentication/session APIs or generation. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.WORLDS_PREVIEW_URL || 'http://127.0.0.1:4261';
const output = path.resolve('.temp/stage-c-worlds');
const results = [];
async function check(label, work) { await work(); results.push({ label, passed: true }); console.log('PASS ' + label); }
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  try {
    for (const series of ['portraits', 'pets', 'groups']) {
      for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]]) {
        const context = await browser.newContext({ viewport: { width, height } });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        const errors = [], mutations = [], mobileRequests = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => { if (request.method() === 'POST') mutations.push(request.url()); if (request.url().includes('/worlds/mobile/')) mobileRequests.push(request.url()); });
        const label = series + ' ' + width + 'x' + height;
        await page.goto(base + '/' + series + '-simplified.next.html', { waitUntil: 'domcontentloaded' });
        const reject = page.getByRole('button', { name: 'Reject Optional', exact: true });
        if (await reject.count()) await reject.first().click();
        await page.locator('#stage-c').waitFor();
        await page.evaluate(() => document.fonts.ready);
        await check(label + ': strips, images, fit, no overflow', async () => {
          assert.equal(await page.locator('.sc-strip').count(), series === 'groups' ? 3 : 4);
          await page.waitForFunction(() => [...document.querySelectorAll('.sc-strip img')].every(img => img.complete && img.naturalWidth > 0));
          await page.waitForFunction(() => Math.abs(document.querySelector('.sc-worlds').getBoundingClientRect().bottom - innerHeight) < 3);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          const bottom = await page.locator('.sc-worlds').evaluate(element => element.getBoundingClientRect().bottom);
          assert.ok(Math.abs(bottom - height) < 3, 'strips fit viewport: ' + bottom);
        });
        await check(label + ': mobile artwork isolated from desktop', async () => {
          assert.ok(await page.evaluate(() => [...document.querySelectorAll('.sc-strip')].every(strip => {
            const asset = window.LitenWorldAssets.series[window.LitenDiscoverySeries].worlds[strip.dataset.world];
            const target = matchMedia(window.LitenWorldAssets.mobileMedia).matches ? 'mobile' : 'desktop';
            return strip.querySelector('img').currentSrc === new URL(asset[target].src, location.href).href;
          })));
          if (width > 600) assert.deepEqual(mobileRequests, []);
        });
        await page.screenshot({ path: path.join(output, series + '-worlds-' + width + 'x' + height + '.png') });
        await page.locator('.sc-strip[data-world="toys"]').click();
        await check(label + ': complete world galleries, unique tiles, all preview images load', async () => {
          const worlds = await page.locator('.sc-tabs button').evaluateAll(buttons => buttons.map(button => button.dataset.world));
          const allIds = [];
          for (const world of worlds) {
            await page.locator('.sc-tabs button[data-world="' + world + '"]').click();
            const expected = await page.evaluate(world => Object.entries(window.LitenWorldAssets.series[window.LitenDiscoverySeries].assignments).filter(([, value]) => value === world).map(([id]) => id).sort(), world);
            const actual = await page.locator('.sc-effect').evaluateAll(cards => cards.map(card => card.dataset.effect).sort());
            assert.deepEqual(actual, expected);
            allIds.push(...actual);
            await page.locator('.sc-effect img').evaluateAll(images => Promise.all(images.map(img => { img.loading = 'eager'; return img.decode(); })));
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            await page.screenshot({ path: path.join(output, series + '-' + world + '-gallery-' + width + 'x' + height + '.png') });
          }
          assert.equal(allIds.length, { portraits: 66, pets: 36, groups: 48 }[series]);
          assert.equal(new Set(allIds).size, allIds.length);
          await page.locator('.sc-tabs button[data-world="toys"]').click();
        });
        await check(label + ': correct series/world gallery and full-screen preview', async () => {
          const ids = await page.locator('.sc-effect').evaluateAll(cards => cards.map(card => card.dataset.effect));
          assert.ok(ids.length);
          assert.ok(await page.evaluate(({ series, ids }) => ids.every(id => window.LitenWorldAssets.series[series].assignments[id] === 'toys'), { series, ids }));
          assert.equal(await page.locator('#sc-continue').isDisabled(), true);
          await page.locator('.sc-effect').first().click();
          assert.ok(await page.locator('.sc-preview').evaluate(element => element.open));
          if (width < 1025) assert.equal(await page.locator('.sc-preview').evaluate(element => element.getBoundingClientRect().height), height);
          await page.screenshot({ path: path.join(output, series + '-effect-preview-' + width + 'x' + height + '.png') });
          await page.keyboard.press('Escape');
          assert.equal(await page.locator('.sc-preview').evaluate(element => element.open), false);
        });
        // Isolated UI fixture: use the actual repository plate as an in-memory
        // source, without calling upload/analyze or pretending this is a login.
        await page.evaluate(async () => {
          const source = document.querySelector('.sc-effect img').src;
          const blob = await (await fetch(source)).blob();
          const photo = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); });
          if (window.LitenDiscoverySeries === 'groups') {
            window.__SRC.dataUrl = photo; document.getElementById('cur').dataset.state = 'ready';
          } else window.uploadedPhotoDataUrl = photo;
        });
        await check(label + ': native selection, highlight, back preservation, Shape blocked', async () => {
          await page.locator('.sc-effect').first().click();
          await page.locator('.sc-select').click();
          assert.equal(await page.locator('.sc-preview').evaluate(element => element.open), false);
          assert.equal(await page.locator('.sc-effect[aria-pressed=true]').count(), 1);
          assert.equal(await page.locator('#sc-continue').isEnabled(), true);
          const before = await page.evaluate(() => window.LitenDiscoveryBridge.selected());
          await page.locator('.sc-tabs button[data-world="elemental"]').click();
          await page.locator('.sc-tabs button[data-world="toys"]').click();
          assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), before);
          await page.locator('#sc-back').click();
          await page.locator('.sc-strip[data-world="toys"]').click();
          assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), before);
          await page.locator('#sc-continue').click();
          assert.ok(await page.locator('.sc-checkpoint').evaluate(element => element.open));
          await page.locator('.sc-checkpoint button').click();
        });
        await page.screenshot({ path: path.join(output, series + '-gallery-' + width + 'x' + height + '.png') });
        if (series === 'portraits') await check(label + ': 15 Ages Past tiles and explicit man/woman selection', async () => {
          const ids = ['fabulous_fifties_man', 'disco_king', 'union_soldier', 'egyptian_pharaoh', 'roman_general', 'viking_warrior', 'wwii_soldier'];
          await page.waitForFunction(ids => ids.every(id => window.PREVIEWS?.effects?.[id]), ids);
          await page.locator('.sc-tabs button[data-world="ages-past"]').click();
          assert.equal(await page.locator('.sc-effect').count(), 15);
          for (const subject of ['man', 'woman']) {
            await page.evaluate(subject => { window.SUBJECT = subject; }, subject);
            for (const id of ids) {
              const card = page.locator('.sc-effect[data-effect="' + id + '"]');
              await card.click().catch(async error => {
                console.log(JSON.stringify(await page.evaluate(() => ({scrollY, innerHeight, html: {height: getComputedStyle(document.documentElement).height,overflow: getComputedStyle(document.documentElement).overflow},body:{height:getComputedStyle(document.body).height,overflow:getComputedStyle(document.body).overflow},cards:[...document.querySelectorAll('.sc-effect')].map(e=>({id:e.dataset.effect,top:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height})), scrollHeight:document.documentElement.scrollHeight}))));
                await page.screenshot({path:path.join(output,'failed-gallery.png')}); throw error;
              });
              const image = page.locator('.sc-preview img');
              await image.evaluate(img => img.decode());
              assert.ok((await image.getAttribute('src')).endsWith('/' + id + '/' + subject + '@2x.jpg'));
              await page.locator('.sc-select').click();
              assert.equal(await card.getAttribute('aria-pressed'), 'true');
              const selected = await page.evaluate(() => window.SELECTED.map(item => ({ key: item.key, baseId: item.baseId })));
              const expected = await page.evaluate(({ id, subject }) => window.EFFECT_REGISTRY.variantFor(id, subject).id, { id, subject });
              assert.deepEqual(selected, [{ key: expected, baseId: id }]);
              assert.deepEqual(await page.evaluate(() => window.LitenDiscoveryBridge.selected()), [id]);
            }
          }
          await page.screenshot({ path: path.join(output, 'portraits-ages-past-' + width + 'x' + height + '.png') });
        });
        await check(label + ': no generation/payment requests or script errors', async () => {
          assert.deepEqual(mutations.filter(url => /generate|render|craft|checkout|stripe|prodigi/.test(url)), []);
          assert.deepEqual(errors, []);
        });
        await context.close();
      }
    }
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
