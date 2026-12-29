import '../tests/helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raster, encodeCicn, writeResourceFork } from '../tools/theme-author/index.js';

const { loadOwnedTheme, loadTheme } = await import('./loadTheme.ts');
const { themeView } = await import('./ownedTheme.ts');
const { loadKaleidoscopeScheme, loadOwnedKaleidoscopeScheme } = await import('./loadKaleidoscopeScheme.ts');
const { createThemeResolver, createOwnedThemeResolver } = await import('./declarative/theme.ts');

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
function serveFork(t) {
  const fetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetch; });
  globalThis.fetch = async () => new Response(fork);
}

for (const [bundle, archive] of [[loadTheme, loadKaleidoscopeScheme], [loadOwnedTheme, loadOwnedKaleidoscopeScheme]]) {
  test(bundle.name + ' snapshots opaque icon requests per load and keeps the engine defaults', async t => {
    serveFork(t);
    const options = { source: 'scheme.rsrc', meta: { name: 'Swatches' } };
    const base = await bundle('/base', options);
    t.after(() => base.dispose?.());
    assert.deepEqual(prepared(base), [engine]);

    const ids = [extra, extra, mono, missing];
    const pending = bundle('/sample/', { ...options, base, opaqueCicnIds: ids, yieldBetweenStages: true });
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
    for (const opts of [{}, { opaqueCicnIds: [] }, { opaqueCicnIds: [missing] }]) {
      const later = await bundle('/sample', { ...options, ...opts });
      try { assert.deepEqual(prepared(later), [engine]); } finally { later.dispose?.(); }
    }
  });

  test(archive.name + ' adds opaque icons to the defaults or an explicit replacement', async () => {
    for (const [options, expected] of [
      [{}, [engine]],
      [{ opaqueCicnIds: [] }, [engine]],
      [{ opaqueCicnIds: [extra] }, [engine, extra]],
      [{ iconBlitCicnIds: [] }, []],
      [{ iconBlitCicnIds: [extra] }, [extra]],
      [{ iconBlitCicnIds: [], opaqueCicnIds: [extra] }, [extra]],
      [{ iconBlitCicnIds: [other], opaqueCicnIds: [extra, other] }, [extra, other]],
      [{ iconBlitCicnIds: undefined }, []],
      [{ iconBlitCicnIds: undefined, opaqueCicnIds: [extra] }, [extra]],
      [{ opaqueCicnIds: new Set([extra]) }, [engine, extra]],
      [null, [engine]],
    ]) {
      const theme = await archive(fork, options);
      try { assert.deepEqual(prepared(theme), expected, JSON.stringify(options)); } finally { theme.dispose?.(); }
    }
  });

  test(archive.name + ' copies the opaque icon list before it yields', async () => {
    const ids = [extra];
    // A Blob is read asynchronously, so the list changes while the load is pending.
    const pending = archive(new Blob([fork]), { opaqueCicnIds: ids });
    ids.splice(0, 1, other);
    const theme = await pending;
    try { assert.deepEqual(prepared(theme), [engine, extra]); } finally { theme.dispose?.(); }
  });
}

for (const create of [createThemeResolver, createOwnedThemeResolver]) {
  test(create.name + ' applies its opaque icon list to every bundle and the base', async t => {
    serveFork(t);
    const ids = [extra];
    const themes = ['base', 'sample'].map(slug => ({ slug, name: slug, source: 'scheme.rsrc', meta: { name: slug } }));
    const resolver = create({ baseSlug: 'base', themes, opaqueCicnIds: ids });
    t.after(() => resolver.dispose());
    ids.splice(0, 1, other);
    const theme = await resolver.load('sample');
    assert.deepEqual(prepared(theme), [engine, extra]);
    assert.deepEqual(prepared(theme.base), [engine, extra]);

    const plain = create({ themes });
    t.after(() => plain.dispose());
    assert.deepEqual(prepared(await plain.load('sample')), [engine]);
  });
}
