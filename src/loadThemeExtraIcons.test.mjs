import '../tests/helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raster, encodeCicn, writeResourceFork } from '../tools/theme-author/index.js';

const { loadOwnedTheme, loadTheme } = await import('./loadTheme.ts');
const { themeView } = await import('./ownedTheme.ts');
const { loadKaleidoscopeScheme, loadOwnedKaleidoscopeScheme } = await import('./loadKaleidoscopeScheme.ts');

const engine = -8272, extra = -135, mono = 46, other = 47, missing = 48;
const fork = writeResourceFork([engine, extra, mono, other].map(id => ({
  type: 'cicn', id, data: encodeCicn(new Raster(3, 1)
    .set(0, 0, '#000000').swatch(1, 0, '#00ff00').set(2, 0, id === mono ? '#000000' : '#ffffff')),
})));

function elements(theme) {
  return new Map(Object.values(themeView(theme).manifest.chromeElements).map(e => [e.sourceCicnId, e]));
}
function prepared(theme) {
  return [...elements(theme)].filter(([, e]) => e.iconBlit).map(([id]) => id).sort((a, b) => a - b);
}

for (const [bundle, archive] of [[loadTheme, loadKaleidoscopeScheme], [loadOwnedTheme, loadOwnedKaleidoscopeScheme]]) {
  test(bundle.name + ' snapshots extra icon requests per load and keeps the engine defaults', async t => {
    const fetch = globalThis.fetch;
    t.after(() => { globalThis.fetch = fetch; });
    globalThis.fetch = async () => new Response(fork);
    const options = { source: 'scheme.rsrc', meta: { name: 'Swatches' } };
    const base = await bundle('/base', options);
    t.after(() => base.dispose?.());
    assert.deepEqual(prepared(base), [engine]);

    const ids = [extra, extra, mono, missing];
    const pending = bundle('/sample/', { ...options, base, extraIconBlitCicnIds: ids, yieldBetweenStages: true });
    ids.splice(0, ids.length, other);
    const result = await pending;
    t.after(() => result.dispose?.());
    const view = themeView(result);
    assert.equal(view.origin, '/sample');
    assert.equal(view.manifest.name, 'Swatches');
    assert.equal(result.base, base);
    assert.deepEqual(prepared(result), [engine, extra, mono]);
    const entries = elements(result);
    assert.ok(!entries.has(missing));
    assert.deepEqual(entries.get(mono).iconBlit, { pixelSize: 1 });
    assert.ok(entries.get(engine).iconBlit.unmaskedAsset);
    const { asset, iconBlit } = entries.get(extra);
    const pixel = async ref => {
      if (result.assets) return [...result.assets.find(a => a.path === ref).rgba.slice(4, 8)];
      return (await view.asset(ref).pixels()).getPixel(1, 0);
    };
    assert.equal((await pixel(asset))[3], 0);
    assert.deepEqual(await pixel(iconBlit.unmaskedAsset), [0, 255, 0, 255]);
    if (result.dispose) {
      result.dispose();
      await assert.rejects(result.imageUrl(iconBlit.unmaskedAsset), { name: 'AbortError' });
      await themeView(base).asset(elements(base).get(engine).asset).pixels();
    }
    for (const opts of [{}, { extraIconBlitCicnIds: [] }, { extraIconBlitCicnIds: [missing] }]) {
      const later = await bundle('/sample', { ...options, ...opts });
      try { assert.deepEqual(prepared(later), [engine]); } finally { later.dispose?.(); }
    }
  });

  test(archive.name + ' retains explicit replacement semantics', async () => {
    for (const ids of [[], [extra]]) {
      const theme = await archive(fork, { iconBlitCicnIds: ids });
      try { assert.deepEqual(prepared(theme), ids); } finally { theme.dispose?.(); }
    }
  });
}
