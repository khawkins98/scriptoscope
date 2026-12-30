// Independent acceptance checks for docs/spec/engine/shaded-window-selection.md (#711, SV1-SV6).
// Written from the spec, not from an implementation. Only public entry points are observed:
// renderWindow, getWindowGeometry, WindowManager and the rendered DOM.
import { readFileSync } from 'node:fs';
import { test as base, expect, openHarness, attachObservations } from './fixtures.mjs';

const BUNDLED = JSON.parse(readFileSync(new URL('../../demo/themes-manifest.json', import.meta.url))).map(theme => theme.slug);
const SCHEMES = [...BUNDLED, 'reference'];
const runtimePath = mode => mode === 'built' ? '/dist/scriptoscope.js' : '/src/index.ts';

// Each mode decodes the 19 archives once and keeps the page for all its tests.
const corpus = mode => [async ({ browser, servers }, use) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
  try {
    await openHarness(page, servers, mode);
    await page.evaluate(async ({ runtime, slugs }) => {
      const api = await import(runtime), h = await import('/tests/rendering-options/shaded-window-selection-fixture.mjs');
      window.shaded = { api, h, corpus: await h.loadCorpus(api, slugs) };
    }, { runtime: runtimePath(mode), slugs: SCHEMES });
    await use(page);
  } finally { await page.close(); }
}, { scope: 'worker', timeout: 180_000 }];
const test = base.extend({ sourceCorpus: corpus('source'), builtCorpus: corpus('built') });
const onCorpus = (mode, body) => mode === 'built'
  ? async ({ builtCorpus }, info) => body(builtCorpus, info)
  : async ({ sourceCorpus }, info) => body(sourceCorpus, info);

/** Synthetic schemes: draw each request directly and through WindowManager, both shaded. */
const drawSynthetic = (page, requests) => page.evaluate(async requests => {
  const { api, h } = window.shaded, rows = [];
  for (const { theme: spec, base, type, state = 'active' } of requests) {
    const { keys, art } = Array.isArray(spec) ? { keys: spec } : spec;
    const theme = h.flatTheme(keys, { art, ...(base ? { base: h.flatTheme(base, { shade: 1 }) } : {}) });
    const options = { windowType: type, title: '', width: 240, height: 120, state };
    const flagged = await h.draw(api, theme, { ...options, collapsed: true });
    const managed = await h.drawManaged(api, theme, options);
    const body = snap => [snap.geometry.body.w, snap.geometry.body.h];
    rows.push({ type, state,
      direct: [h.drawnFrom(theme, flagged), ...body(flagged)], managed: [h.drawnFrom(theme, managed), ...body(managed)],
      sameAsExpanded: !h.differences(flagged, await h.draw(api, theme, options)).length,
      sameAsZeroHeight: !h.differences(flagged, await h.draw(api, theme, { ...options, height: 0 })).length });
  }
  return rows;
}, requests);

/** A missing rule fails hundreds of rows, so report the count and the first few. */
const expectNone = (list, label) => expect.soft({ count: list.length, first: list.slice(0, 8) }, label).toEqual({ count: 0, first: [] });
const expectDrawn = (row, expected, label) => {
  expect.soft(row.direct, `renderWindow: ${label}`).toEqual(expected);
  expect.soft(row.managed, `WindowManager: ${label}`).toEqual(expected);
};

for (const mode of ['source', 'built']) {
  test(`${mode}: case 1, SV5/SV6: in every bundled scheme the flag alone equals the explicit variant and the managed window`, onCorpus(mode, async (page, info) => {
    const result = await page.evaluate(async () => {
      const { api, h, corpus } = window.shaded;
      const out = { cases: 0, variant: 0, expandedArtwork: 0, popup: 0, unpainted: [],
        variantMismatch: [], expandedMismatch: [], popupMismatch: [], managedMismatch: [], contentMismatch: [],
        evidence: {} };
      const bump = (table, type, slug) => { (table[type] ??= new Set()).add(slug); };
      const have = {}, pixels = {}, size = {};
      for (const { slug, theme } of corpus) {
        const builtIn = h.isBuiltIn(theme);
        for (const type of h.PUBLIC_TYPES) for (const state of ['active', 'inactive']) for (const title of ['Inspector', '']) {
          const label = `${slug} ${type} ${state} ${title ? 'titled' : 'untitled'}`;
          const options = { windowType: type, state, title, width: 300, height: 200 };
          const flagged = await h.draw(api, theme, { ...options, collapsed: true });
          const key = h.shadedKey(theme, type), popup = type === 'popup-window' && h.ownsType(theme, 'popup-window', 'wnd--12320');
          out.cases++;
          if (!h.painted(flagged)) out.unpainted.push(label);
          // Without its shaded types a scheme can only draw the expanded artwork (SV6).
          const expandedArtwork = () => h.withTypes(theme, key => !h.isShadedKey(key), () => h.draw(api, theme, { ...options, collapsed: true }));
          let expected, mismatch;
          if (key) {
            out.variant++; mismatch = out.variantMismatch;
            expected = await h.draw(api, theme, { ...options, windowType: key, collapsed: true });
            const old = await expandedArtwork();
            bump(have, type, slug);
            if (!h.sameChrome(expected, old)) bump(pixels, type, slug);
            if (expected.geometry.width !== old.geometry.width || expected.geometry.height !== old.geometry.height) bump(size, type, slug);
          } else if (popup) {
            out.popup++; mismatch = out.popupMismatch;
            expected = await h.draw(api, theme, options);
          } else {
            out.expandedArtwork++; mismatch = out.expandedMismatch;
            expected = await expandedArtwork();
          }
          const differs = h.differences(flagged, expected);
          if (differs.length) mismatch.push(`${label}: ${differs}, ${h.sizes(flagged)} not ${h.sizes(expected)}`);
          // Shading empties the drawn type's title axis. Only a built-in variant hides its content.
          const side = type === 'side-floating-utility-window' && h.ownsType(theme, type, 'wnd--14296');
          const body = popup ? [300, 200] : side ? [0, 200] : [300, 0], hidden = !!key && builtIn;
          const actual = [flagged.geometry.body.w, flagged.geometry.body.h, flagged.content.hidden, flagged.content.inert];
          if (String(actual) !== String([...body, hidden, hidden])) out.contentMismatch.push(`${label}: ${actual} not ${[...body, hidden, hidden]}`);
          const managed = await h.drawManaged(api, theme, options), managedDiffers = h.managedDifferences(managed, flagged);
          if (managed.collapsed === popup) managedDiffers.push('reported state');
          if (managedDiffers.length) out.managedMismatch.push(`${label}: ${managedDiffers}, ${h.sizes(flagged)} not ${h.sizes(managed)}`);
        }
      }
      for (const [type, slugs] of Object.entries(have)) out.evidence[type] = [slugs.size, pixels[type]?.size ?? 0, size[type]?.size ?? 0];
      return out;
    });
    await attachObservations(info, 'shaded-window-selection', `${mode}-case-1`, { mode, result });
    // 19 schemes x 9 types x 2 states x 2 titles. Every combination is one of the three outcomes.
    expect(BUNDLED).toHaveLength(18);
    expect([result.cases, result.variant, result.popup, result.expandedArtwork]).toEqual([684, 184, 52, 448]);
    // Spec "Evidence": schemes with a variant, and how many differ from the emptied expanded artwork
    // in pixels and in outer size. A selection that did nothing could not match both columns.
    expect.soft(result.evidence, 'spec evidence: schemes with a variant, different pixels, different size').toEqual({ 'document-window': [18, 18, 15], 'titled-utility-window': [11, 11, 10],
      'no-title-utility-window': [9, 9, 8], 'side-floating-utility-window': [8, 3, 3] });
    expectNone(result.unpainted, 'every frame is painted');
    expectNone(result.variantMismatch, 'SV5: flag alone equals the explicit variant with the flag');
    expectNone(result.expandedMismatch, 'SV6: without a variant the emptied expanded frame is unchanged');
    expectNone(result.popupMismatch, 'SV2: a popup ignores the flag');
    expectNone(result.contentMismatch, 'shaded body size and hidden content');
    expectNone(result.managedMismatch, 'the managed window draws the same frame');
  }));

  test(`${mode}: SV5 result: pressed buttons, collapsed states, scale and every spelling equal the explicit variant`, onCorpus(mode, async page => {
    const result = await page.evaluate(async () => {
      const { api, h, corpus } = window.shaded, out = { cases: 0, mismatch: [], pressed: 0 };
      const variants = [{}, { state: 'inactive' }, { state: 'collapsed-active' }, { state: 'collapsed-inactive' }, { scale: 2 },
        { pressedWidget: 'close' }, { pressedWidget: 'zoom' }, { pressedWidget: 'collapse' }];
      for (const { slug, theme } of corpus) for (const [type, names] of Object.entries(h.SHADED_NAMES)) {
        if (!h.shadedKey(theme, type)) continue;
        let normal;
        for (const [i, extra] of variants.entries()) {
          const options = { title: 'Inspector', width: 180, height: 100, collapsed: true, ...extra };
          const expected = await h.draw(api, theme, { ...options, windowType: names[i % names.length] });
          const actual = await h.draw(api, theme, { ...options, windowType: type }), differs = h.differences(actual, expected);
          normal ??= expected; out.cases++;
          if (extra.pressedWidget && !h.sameChrome(expected, normal)) out.pressed++;
          if (differs.length) out.mismatch.push(`${slug} ${type} ${JSON.stringify(extra)}: ${differs}`);
        }
      }
      // `utility` is headless, but its shaded form can be a titled type (spec "Known limits"). The
      // title then follows the variant, as it does for a call that names it.
      out.generic = [];
      for (const { slug, theme } of corpus) {
        if (!h.shadedKey(theme, 'titled-utility-window')) continue;
        const name = slug === 'animals' ? 'collapsed-no-title-utility' : 'collapsed-titled-utility';
        const options = { title: 'Inspector', width: 180, height: 100 };
        const actual = await h.draw(api, theme, { ...options, windowType: 'utility', collapsed: true });
        const differs = h.differences(actual, await h.draw(api, theme, { ...options, windowType: name, collapsed: true }));
        differs.push(...h.managedDifferences(await h.drawManaged(api, theme, { ...options, windowType: 'utility', state: 'active' }), actual).map(part => `managed ${part}`));
        out.cases++;
        if (differs.length) out.generic.push(`${slug}: ${differs}`);
      }
      // A document window is the default type, so the bare flag shades it too.
      const { theme } = corpus.find(entry => entry.slug === 'windows-95');
      out.defaultType = h.differences(await h.draw(api, theme, { collapsed: true }), await h.draw(api, theme, { windowType: 'collapsed-document-window', collapsed: true }));
      return out;
    });
    expect(result.cases).toBe(46 * 8 + 11);
    expect(result.pressed, 'pressed artwork really changes pixels').toBeGreaterThanOrEqual(46);
    expectNone(result.mismatch, 'SV5: every call equals the explicit variant');
    expectNone(result.generic, 'the generic name `utility` equals the variant it finds');
    expect.soft(result.defaultType, 'default window type').toEqual([]);
  }));

  test(`${mode}: SV5 managed press: holding Close on a shaded window paints the shaded pressed artwork`, onCorpus(mode, async page => {
    // One recipe and one built-in scheme whose shaded titled utility has visible pressed Close artwork.
    for (const slug of ['animals', 'platinum-8']) {
      const start = await page.evaluate(async slug => {
        const { api, h, corpus } = window.shaded, { theme } = corpus.find(entry => entry.slug === slug);
        const options = { windowType: 'titled-utility-window', title: 'Inspector', width: 180, height: 100, state: 'active' };
        const normal = await h.draw(api, theme, { ...options, collapsed: true });
        const pressed = await h.draw(api, theme, { ...options, collapsed: true, pressedWidget: 'close' });
        const manager = new api.WindowManager();
        const host = await manager.add(theme, options, { onClose() {} }, { collapsed: true });
        Object.assign(host.style, { position: 'fixed', left: '40px', top: '40px' });
        document.body.append(host);
        window.shaded.press = {
          // Which direct frame the live managed canvas equals right now.
          painted() {
            const live = h.snapshot(api, host.shadowRoot.querySelector('.scriptoscope-window'));
            return h.sameChrome(live, normal) ? 'shaded' : h.sameChrome(live, pressed) ? 'shaded, Close pressed' : 'something else';
          },
          dispose() { manager.remove(host); host.remove(); delete window.shaded.press; },
        };
        const box = host.shadowRoot.querySelector('.scriptoscope-titlewidget-close').getBoundingClientRect();
        return { visible: !h.sameChrome(pressed, normal), builtIn: h.isBuiltIn(theme), x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }, slug);
      const painted = () => page.evaluate(() => window.shaded.press.painted());
      try {
        expect(start.builtIn, `${slug} frame kind`).toBe(slug === 'platinum-8');
        expect(start.visible, `${slug} has visible pressed Close artwork`).toBe(true);
        expect(await painted(), `${slug} before the press`).toBe('shaded');
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        await expect.configure({ soft: true }).poll(painted, { message: `${slug} while Close is held` }).toBe('shaded, Close pressed');
        await page.mouse.up();
        await expect.poll(painted, { message: `${slug} after release` }).toBe('shaded');
      } finally {
        await page.mouse.up();
        await page.evaluate(() => window.shaded.press.dispose());
      }
    }
  }));

  test(`${mode}: SV2/SV5: a discovered name that renders a popup keeps the expanded popup`, onCorpus(mode, async page => {
    // The child's my-tool has no active artwork, so the base owns the active request and supplies the
    // name collapsed-my-tool. That name is resolved from the child, whose first usable type is its popup.
    // The result must equal a call that names the variant, and SV2 makes that call ignore the flag.
    // Direct calls only: the managed window for this scheme has a separate problem.
    const child = { keys: ['popup-window', 'my-tool'], art: { 'my-tool': ['inactive'] } }, tools = ['my-tool', 'collapsed-my-tool'];
    const [found, named, control] = await drawSynthetic(page, [
      { theme: child, base: tools, type: 'my-tool' }, { theme: child, base: tools, type: 'collapsed-my-tool' },
      // Control: without the child's popup the same request draws the base variant.
      { theme: [], base: tools, type: 'my-tool' },
    ]);
    expect.soft(found.direct, 'discovered name').toEqual(['popup-window:active', 240, 120]);
    expect.soft(named.direct, 'explicit name').toEqual(['popup-window:active', 240, 120]);
    expect.soft(named.sameAsExpanded, 'explicit name equals the call without the flag').toBe(true);
    expect.soft(control.direct, 'control: the base supplies the variant').toEqual(['base/collapsed-my-tool:active', 240, 0]);
  }));

  test(`${mode}: case 2, SV1: without the flag expanded windows, collapsed types and collapsed states are unchanged`, onCorpus(mode, async page => {
    const result = await page.evaluate(async () => {
      const { api, h, corpus } = window.shaded, out = { requests: 0, shadedTypes: 0, mismatch: [], shadedMismatch: [] };
      for (const { slug, theme } of corpus) {
        const builtIn = h.isBuiltIn(theme);
        const emptied = (type, shut) => !(builtIn && shut) ? [300, 200, false, false]
          : /side/.test(type) ? [0, 200, true, true] : [300, 0, true, true];
        const body = snap => [snap.geometry.body.w, snap.geometry.body.h, snap.content.hidden, snap.content.inert];
        // A scheme that has no shaded types cannot select one, so equality proves none was selected.
        for (const type of h.PUBLIC_TYPES) for (const state of ['active', 'inactive', 'collapsed-active', 'collapsed-inactive']) {
          const label = `${slug} ${type} ${state}`, options = { windowType: type, state, title: 'Inspector', width: 300, height: 200 };
          const expected = await h.withTypes(theme, key => !h.isShadedKey(key), () => h.draw(api, theme, options)), shut = state.startsWith('collapsed');
          for (const flag of shut ? [{}] : [{}, { collapsed: false }]) {
            const actual = await h.draw(api, theme, { ...options, ...flag }), differs = h.differences(actual, expected);
            out.requests++;
            if (String(body(actual)) !== String(emptied(type, shut))) differs.push(`body ${body(actual)}`);
            if (differs.length) out.mismatch.push(`${label} ${JSON.stringify(flag)}: ${differs}`);
          }
        }
        // A shaded type without the flag keeps its own artwork at the full requested size.
        for (const [type, names] of Object.entries(h.SHADED_NAMES)) {
          const key = h.shadedKey(theme, type);
          if (!key) continue;
          for (const state of ['active', 'inactive']) for (const name of names) {
            const options = { windowType: name, state, title: 'Inspector', width: 300, height: 200 };
            const only = await h.withTypes(theme, other => other === key, () => h.draw(api, theme, options));
            const actual = await h.draw(api, theme, options), differs = h.differences(actual, only);
            out.shadedTypes++;
            if (String(body(actual)) !== String(emptied(type, true))) differs.push(`body ${body(actual)}`);
            if (differs.length) out.shadedMismatch.push(`${slug} ${name} ${state}: ${differs}`);
          }
        }
      }
      return out;
    });
    expect(result.requests).toBe(19 * 9 * (2 * 2 + 2));
    expect(result.shadedTypes).toBe((18 * 2 + (11 + 9 + 8) * 3) * 2);
    expectNone(result.mismatch, 'expanded types and collapsed states');
    expectNone(result.shadedMismatch, 'collapsed types');
  }));

  test(`${mode}: case 3, SV2: a request that renders a popup ignores the flag even when a variant exists`, onCorpus(mode, async page => {
    const theme = ['popup-window', 'wnd--14300'], trap = ['popup-window', 'collapsed-popup-window'];
    const rows = await drawSynthetic(page, [
      { theme, type: 'titled-utility-window' }, { theme, type: 'titled-utility-window', state: 'inactive' },
      { theme, type: 'popup-window' }, { theme: trap, type: 'popup-window' }, { theme: ['wnd--12320'], type: 'popup-window' },
      // Controls: the variant is usable when named, and discovery does find it for a real titled utility.
      { theme, type: 'collapsed-titled-utility-window' }, { theme: ['titled-utility-window', 'wnd--14300'], type: 'titled-utility-window' },
    ]);
    for (const [i, key] of ['popup-window:active', 'popup-window:inactive', 'popup-window:active', 'popup-window:active', 'wnd--12320:active'].entries()) {
      expectDrawn(rows[i], [key, 240, 120], `${rows[i].type} ${rows[i].state} keeps the expanded popup`);
      expect.soft(rows[i].sameAsExpanded, `${rows[i].type} equals the call without the flag`).toBe(true);
    }
    expectDrawn(rows[5], ['wnd--14300:active', 240, 0], 'explicit variant control');
    expect.soft(rows[6].managed, 'discoverable variant control').toEqual(['wnd--14300:active', 240, 0]);
  }));

  test(`${mode}: case 4, SV2/SV3: without a usable type a popup keeps its height and other requests shade the CSS fallback`, onCorpus(mode, async page => {
    // The second scheme has a usable shaded type, but its expanded type has no active artwork. The
    // expanded selection still finds nothing, so an active request must not reach the variant.
    const inactiveOnly = key => ({ keys: [key, `collapsed-${key}`], art: { [key]: ['inactive'] } });
    const popups = [{ theme: [], type: 'popup-window' }, { theme: [], type: 'wnd--12320' }, { theme: inactiveOnly('popup-window'), type: 'popup-window' }];
    const others = [...['document-window', 'dialog', 'titled-utility-window', 'side-floating-utility-window', 'my-tool', 'collapsed-document-window']
      .map(type => ({ theme: [], type })), { theme: inactiveOnly('document-window'), type: 'document-window' }];
    const rows = await drawSynthetic(page, [...popups, ...others, { theme: inactiveOnly('document-window'), type: 'document-window', state: 'inactive' }]);
    rows.slice(0, 3).forEach((row, i) => {
      expectDrawn(row, ['css', 240, 120], `popup ${i} keeps its height`);
      expect.soft(row.sameAsExpanded, `popup ${i} equals the call without the flag`).toBe(true);
    });
    rows.slice(3, 10).forEach((row, i) => {
      expectDrawn(row, ['css', 240, 0], `fallback ${i} ${row.type}`);
      expect.soft(row.sameAsZeroHeight, `fallback ${i} ${row.type} is today's zero-height fallback`).toBe(true);
    });
    expect.soft(rows[10].managed, 'control: the variant is usable once the expanded type is').toEqual(['collapsed-document-window:inactive', 240, 0]);
  }));

  test(`${mode}: case 5, SV4: an already shaded type is used as given, directly and managed`, onCorpus(mode, async page => {
    const tool = ['my-tool', 'collapsed-my-tool-palette', 'collapsed-my-tool'];
    // Searching again from a shaded name tries `collapsed-<name>` first, so these keys catch a second search.
    const raw = ['document-window', 'collapsed-wnd--14332', 'collapsed-collapsed-document-window', 'wnd--14332'];
    const rows = await drawSynthetic(page, [
      { theme: tool, type: 'collapsed-my-tool' }, { theme: tool, type: 'collapsed-my-tool', state: 'inactive' },
      { theme: raw, type: 'wnd--14332' }, { theme: raw, type: 'collapsed-document-window' },
      { theme: ['document-window', 'collapsed-collapsed-document-window'], type: 'collapsed-document-window' },
      // Expanded requests are mapped once, not twice.
      { theme: tool, type: 'my-tool' }, { theme: raw, type: 'document-window' },
      // Control: the longer name is found when it is the only match.
      { theme: tool.slice(0, 2), type: 'my-tool' },
    ]);
    expectDrawn(rows[0], ['collapsed-my-tool:active', 240, 0], 'collapsed-my-tool');
    expectDrawn(rows[1], ['collapsed-my-tool:inactive', 240, 0], 'inactive collapsed-my-tool');
    expectDrawn(rows[2], ['wnd--14332:active', 240, 0], 'raw shaded key');
    expectDrawn(rows[3], ['wnd--14332:active', 240, 0], 'canonical name of a raw shaded key');
    expectDrawn(rows[4], ['document-window:active', 240, 0], 'missing shaded type falls back without another search');
    expectDrawn(rows[5], ['collapsed-my-tool:active', 240, 0], 'my-tool maps once');
    expectDrawn(rows[6], ['wnd--14332:active', 240, 0], 'document-window maps once');
    expectDrawn(rows[7], ['collapsed-my-tool-palette:active', 240, 0], 'control: my-tool finds the longer name');
  }));

  test(`${mode}: case 6, SV5/SV6: only the owner of the expanded frame supplies the variant`, onCorpus(mode, async page => {
    const base = ['document-window', 'collapsed-document-window'], tools = ['my-tool', 'collapsed-my-tool'];
    const child = { keys: tools, art: { 'my-tool': ['inactive'] } };
    const rows = await drawSynthetic(page, [
      { theme: ['document-window'], base, type: 'document-window' }, { theme: ['document-window'], base, type: 'document-window', state: 'inactive' },
      { theme: [], base, type: 'document-window' }, { theme: [], base, type: 'document-window', state: 'inactive' },
      // A name borrowed from the base would resolve to the child's first type, not to my-tool.
      { theme: ['other-tool', 'my-tool'], base: tools, type: 'my-tool' },
      // The child's my-tool has no active artwork, so the base owns the active request and is searched.
      // The name it returns is resolved from the child, which draws its own (spec "Selection").
      { theme: child, base: tools, type: 'my-tool' },
    ]);
    expectDrawn(rows[0], ['document-window:active', 240, 0], 'child frame without a variant');
    expectDrawn(rows[1], ['document-window:inactive', 240, 0], 'inactive child frame without a variant');
    expectDrawn(rows[2], ['base/collapsed-document-window:active', 240, 0], 'empty child uses the base variant');
    expectDrawn(rows[3], ['base/collapsed-document-window:inactive', 240, 0], 'inactive empty child uses the base variant');
    expectDrawn(rows[4], ['my-tool:active', 240, 0], 'custom child frame without a variant');
    expectDrawn(rows[5], ['collapsed-my-tool:active', 240, 0], 'discovered name resolves from the requested theme');
  }));

  test(`${mode}: SV5 discovery: search order, requested type and usable artwork`, onCorpus(mode, async page => {
    // Listed worst first: manifest order must only matter for the final name match.
    const names = ['collapsed-old-titled-utility-bar', 'wnd--14300', 'collapsed-titled-utility', 'collapsed-titled-utility-window'];
    const shut = 'collapsed-document-window', utility = ['titled-utility-window', 'collapsed-titled-utility'];
    const rows = await drawSynthetic(page, [
      ...names.map((_, i) => ({ theme: ['titled-utility-window', ...names.slice(0, i + 1)], type: 'titled-utility-window' })),
      { theme: utility, type: 'no-title-utility-window' }, { theme: utility, type: 'utility' },
      { theme: { keys: ['document-window', shut], art: { [shut]: ['inactive'] } }, type: 'document-window' },
      { theme: { keys: ['document-window', shut], art: { [shut]: ['inactive'] } }, type: 'document-window', state: 'inactive' },
      { theme: { keys: ['document-window', shut], art: { [shut]: ['active'] } }, type: 'document-window', state: 'inactive' },
      { theme: ['side-floating-utility-window', 'collapsed-side-utility'], type: 'side-floating-utility-window' },
    ]);
    names.forEach((name, i) => expectDrawn(rows[i], [`${name}:active`, 240, 0], `${name} wins over ${names.slice(0, i)}`));
    expectDrawn(rows[4], ['titled-utility-window:active', 240, 0], 'the fallback type that rendered is not searched');
    expectDrawn(rows[5], ['collapsed-titled-utility:active', 240, 0], 'a generic name uses the name match');
    expectDrawn(rows[6], ['document-window:active', 240, 0], 'a variant without artwork for the state is not usable');
    expectDrawn(rows[7], [`${shut}:inactive`, 240, 0], 'a variant with artwork for the state is usable');
    expectDrawn(rows[8], [`${shut}:active`, 240, 0], 'active artwork makes a variant usable');
    expectDrawn(rows[9], ['collapsed-side-utility:active', 0, 120], 'a side variant empties its width');
  }));

  test(`${mode}: case 7: a button inside a shaded built-in window cannot take focus`, onCorpus(mode, async page => {
    const rows = await page.evaluate(async () => {
      const { api, h, corpus } = window.shaded, rows = [];
      const stage = document.createElement('div'); stage.id = 'focus-stage';
      const stop = name => { const input = document.createElement('input'); input.dataset.stop = name; stage.append(input); };
      const mount = (slug, type, win, content, shaded, kind) => {
        const button = document.createElement('button'); button.textContent = 'Consumer'; content.append(button); stage.append(win);
        button.focus();
        rows.push({ kind, slug, type, shaded, focused: document.activeElement === button });
        button.blur();
      };
      const schemes = corpus.filter(({ theme }) => h.isBuiltIn(theme));
      const types = ['document-window', 'titled-utility-window', 'no-title-utility-window'];
      document.body.prepend(stage);
      stop('before');
      for (const { slug, theme } of schemes) for (const type of types) for (const state of ['active', 'inactive']) {
        const win = await api.renderWindow(theme, { windowType: type, state, title: 'Inspector', width: 160, height: 90, collapsed: true });
        mount(slug, type, win, win.querySelector('.scriptoscope-content'), true, 'direct');
      }
      stop('after');
      for (const { slug, theme } of schemes) for (const type of types) {
        const win = await api.renderWindow(theme, { windowType: type, title: 'Inspector', width: 160, height: 90 });
        mount(slug, type, win, win.querySelector('.scriptoscope-content'), false, 'direct');
        const manager = new api.WindowManager(), contentEl = document.createElement('div');
        const host = await manager.add(theme, { windowType: type, title: 'Inspector', width: 160, height: 90 }, {}, { contentEl, collapsed: true });
        host.style.position = 'relative';
        mount(slug, type, host, contentEl, true, 'managed');
        manager.remove(host); host.remove();
      }
      stage.querySelector('[data-stop=before]').focus();
      return rows;
    });
    await page.keyboard.press('Tab');
    const next = await page.evaluate(() => { const at = document.activeElement?.dataset.stop ?? document.activeElement?.textContent;
      document.getElementById('focus-stage').remove(); return at; });
    const direct = rows.filter(row => row.kind === 'direct' && row.shaded), managed = rows.filter(row => row.kind === 'managed');
    const expanded = rows.filter(row => !row.shaded);
    expect([direct.length, managed.length, expanded.length], 'five built-in schemes, three types').toEqual([30, 15, 15]);
    expect(expanded.filter(row => !row.focused), 'control: expanded content takes focus').toEqual([]);
    expect.soft(direct.filter(row => row.focused), 'shaded direct windows').toEqual([]);
    expect.soft(managed.filter(row => row.focused), 'shaded managed windows').toEqual([]);
    expect.soft(next, 'Tab skips every shaded window').toBe('after');
  }));
}
