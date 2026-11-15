const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { pages, additions, generate, generateCollection } = require('../scripts/review/build-stage-c-pages.cjs');
function load(file) { const context = { window: {} }; vm.runInNewContext(fs.readFileSync(file, 'utf8'), context); return context.window; }
const manifest = load('public/simplified/world-assets.next.js').LitenWorldAssets;
test('isolated collection preserves the shared delivery page and all three return destinations', () => {
  const source = fs.readFileSync('public/pets.html','utf8');
  const collection = fs.readFileSync('public/collection-simplified.next.html','utf8');
  assert.equal(collection, generateCollection(source));
  assert.equal(collection.split('\n').length, source.split('\n').length);
  for (const series of ['portraits','pets','groups']) assert.ok(collection.includes("'/"+series+"-simplified.next.html'"));
  for (const script of collection.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!/\bsrc=|application\/ld\+json/.test(script[1])) new vm.Script(script[2]);
  }
});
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
  test(series + ': isolated page preserves source except its explicit collection return path', () => {
    const original = fs.readFileSync('public/' + source, 'utf8');
    const staged = fs.readFileSync('public/' + destination, 'utf8');
    assert.equal(staged, generate(series, original));
    const insert = additions(series, original.includes('\r\n') ? '\r\n' : '\n');
    let restored = staged.replace(insert.head, '').replace(insert.tail, '');
    if (series === 'groups') restored = restored.replace(insert.bridge, '');
    restored = restored.replaceAll('/collection-simplified.next.html?from=', '/collection?from=');
    restored = restored.replace('aspectForced: !!ASPECT_FORCED, aspect: (typeof ASPECT', 'aspect: (typeof ASPECT')
      .replace("if (core.aspect && typeof ASPECT !== 'undefined') { ASPECT = core.aspect; ASPECT_FORCED = !!core.aspectForced; }",
        "if (core.aspect && typeof ASPECT !== 'undefined') ASPECT = core.aspect;");
    restored = restored.replace(/sessionStorage.setItem\('liten_collection_return', '[^']+'\)/g,
      original.match(/sessionStorage.setItem\('liten_collection_return', '[^']+'\)/)[0]);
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
      assert.equal(asset.desktop.provisional, false);
      assert.ok(fs.existsSync('public' + asset.desktop.icon));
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
test('Shape screen is enabled; approved mapping is complete', () => {
  const config = load('public/simplified/discovery-config.next.js').LitenDiscoveryConfig;
  assert.equal(config.connectShape, true);
  assert.equal(manifest.mappingComplete, true);
  assert.equal(manifest.series.groups.worlds['ages-past'], undefined);
  assert.equal(new Set(Object.values(manifest.series).flatMap(series => Object.values(series.worlds).map(asset => asset.desktop.src))).size, 4);
  assert.ok(fs.existsSync('public' + manifest.desktopLogo));
  assert.ok(fs.existsSync('public' + manifest.desktopBackground));
  assert.equal(manifest.mobileMedia, '(max-width: 767px)');
});

for (const [series, counts] of Object.entries({
  portraits: { 'artists-studio': 15, elemental: 26, toys: 10, 'ages-past': 15 },
  pets: { 'artists-studio': 12, elemental: 13, toys: 6, 'ages-past': 5 },
  groups: { 'artists-studio': 21, elemental: 17, toys: 10, 'ages-past': 0 }
})) {
  test(series + ': every selectable tile has exactly one approved world', () => {
    const assignments = manifest.series[series].assignments;
    const tiles = registries[series].effects.filter(effect => effect.body === 'live' && !registries[series].isVariant?.(effect.id));
    assert.deepEqual(Object.keys(assignments).sort(), Array.from(tiles, effect => effect.id).sort());
    for (const [world, count] of Object.entries(counts)) assert.equal(Object.values(assignments).filter(value => value === world).length, count, world);
    // Object evaluation hides duplicate properties; inspect declarations as well.
    const source = fs.readFileSync('public/simplified/world-assets.next.js', 'utf8');
    const block = source.split(series + ': {')[1].match(/assignments: \{([^}]+)\}/)[1];
    const declared = [...block.matchAll(/([a-z0-9_]+):\s*'[^']+'/g)].map(match => match[1]);
    assert.equal(new Set(declared).size, declared.length);
    assert.equal(declared.length, tiles.length);

    const audit = fs.readFileSync('docs/GOVERNANCE/LITEN-approved-150-effect-world-mapping-2026-11-11.md', 'utf8');
    const title = series[0].toUpperCase() + series.slice(1);
    const table = audit.split('**' + title + ' — complete mapping**')[1].split('\n**')[0];
    const rows = [...table.matchAll(/^\|[^|]+\|\s*`([^`]+)`\s*\|[^|]+\|\s*([^|]+)\|/gm)];
    const overrides = series === 'portraits' ? ['daguerreotype'] : series === 'pets' ? ['victorian', 'elizabethan', 'persian_court', 'deco_twenties', 'samurai'] : [];
    for (const [, id, category] of rows) {
      const world = overrides.includes(id) ? 'ages-past' : category.replace('†', '').trim().toLowerCase().replaceAll(' ', '-');
      assert.equal(assignments[id], world, id);
    }
    assert.equal(rows.length + (series === 'portraits' ? 7 : 0), tiles.length);
  });
}
test('Classic configuration does not mount the Simplified presentation or adapter', () => {
  for (const file of ['public/simplified/discovery.next.js', 'public/simplified/studio-bridge.next.js']) {
    // With no document/DOM supplied, any attempted mounting would throw.
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window: { LitenDiscoveryConfig: { mode: 'classic' } } });
  }
});
