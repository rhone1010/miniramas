const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { pages, additions, generate } = require('../scripts/review/build-stage-c-pages.cjs');
function load(file) { const context = { window: {} }; vm.runInNewContext(fs.readFileSync(file, 'utf8'), context); return context.window; }
const manifest = load('public/simplified/world-assets.next.js').LitenWorldAssets;
function petsRegistry() {
  const source = fs.readFileSync('public/pets.html', 'utf8');
  const start = source.indexOf('{', source.indexOf('window.PETS_REGISTRY ='));
  let depth = 0, quoted = false, escaped = false;
  for (let index = start; index < source.length; index++) {
    const char = source[index];
    if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; continue; }
    if (char === '"') quoted = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return JSON.parse(source.slice(start, index + 1));
  }
  throw Error('Pets registry not found');
}
const registries = {
  portraits: load('public/effect-registry.js').EFFECT_REGISTRY,
  pets: petsRegistry(),
  groups: load('public/groups-registry.js').EFFECT_REGISTRY
};
for (const [series, source, destination] of pages) {
  test(series + ': isolated page preserves every original source byte', () => {
    const original = fs.readFileSync('public/' + source, 'utf8');
    const staged = fs.readFileSync('public/' + destination, 'utf8');
    assert.equal(staged, generate(series, original));
    const insert = additions(series, original.includes('\r\n') ? '\r\n' : '\n');
    let restored = staged.replace(insert.head, '').replace(insert.tail, '');
    if (series === 'groups') restored = restored.replace(insert.bridge, '');
    assert.equal(restored, original);
  });
  test(series + ': verified asset paths and registry identities', () => {
    const catalog = registries[series].effects;
    const tiles = catalog.filter(effect => effect.body === 'live' && !registries[series].isVariant?.(effect.id));
    assert.equal(tiles.length, { portraits: 66, pets: 36, groups: 48 }[series]);
    for (const [world, asset] of Object.entries(manifest.series[series].worlds)) {
      for (const target of ['mobile', 'desktop']) assert.ok(fs.existsSync('public' + asset[target].src), asset[target].src);
      assert.ok(asset.mobile.src.startsWith('/simplified/assets/worlds/mobile/'));
      assert.ok(!asset.desktop.src.includes('/worlds/mobile/'));
      assert.equal(asset.desktop.provisional, true);
      assert.ok(catalog.some(effect => effect.id === asset.effectId && effect.body === 'live'), asset.effectId);
      assert.equal(manifest.series[series].assignments[asset.effectId], world);
    }
    for (const [id, world] of Object.entries(manifest.series[series].assignments)) {
      assert.ok(catalog.some(effect => effect.id === id && effect.body === 'live'), id);
      assert.ok(manifest.series[series].worlds[world]);
    }
    assert.equal(Object.keys(manifest.series[series].worlds).length, series === 'groups' ? 3 : 4);
  });
  test(series + ': all original and inserted inline scripts parse', () => {
    const source = fs.readFileSync('public/' + destination, 'utf8');
    for (const script of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!/\bsrc=|application\/ld\+json/.test(script[1])) new vm.Script(script[2]);
    }
  });
}
test('Shape stays disconnected; incomplete mapping is explicitly identified', () => {
  const config = load('public/simplified/discovery-config.next.js').LitenDiscoveryConfig;
  assert.equal(config.connectShape, false);
  assert.equal(manifest.mappingComplete, false);
  assert.equal(manifest.series.groups.worlds['ages-past'], undefined);
  assert.equal(new Set(Object.values(manifest.series).flatMap(series => Object.values(series.worlds).map(asset => asset.desktop.finalFilename))).size, 11);
});
test('Classic configuration does not mount the Simplified presentation or adapter', () => {
  for (const file of ['public/simplified/discovery.next.js', 'public/simplified/studio-bridge.next.js']) {
    // With no document/DOM supplied, any attempted mounting would throw.
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window: { LitenDiscoveryConfig: { mode: 'classic' } } });
  }
});
