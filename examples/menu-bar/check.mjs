// From the checkout root after npm run build. No live server required.
// Chromium and Firefox by default, or pass --chromium-only, --firefox or --webkit.
// Pass --site after npm run build:demo to check the published copy instead.
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import { firstPartySchemes } from '../../scripts/lib/first-party-schemes.mjs';
import { decodePng } from '../../scripts/lib/png-decode.mjs';
import { parseResourceFork } from '../../tools/theme-loader/resource-fork.js';
import { contrastRatio, encodeCicn, encodeCinf, Raster, writeResourceFork } from '../../tools/theme-author/index.js';

// The site publishes the page at the same relative path, below its own prefix.
const site = process.argv.includes('--site');
const origin = 'http://localhost' + (site ? '/scriptoscope' : '');
const served = url => (site ? 'dist/demo' : '.') + new URL(url).pathname.slice(origin.length - 'http://localhost'.length);

// Change only the menu resources in a first-party archive. All meaningful
// palette samples are hidden. Divider channels are either zero or full intensity.
function menuFixture(kind) {
  const entries = parseResourceFork(readFileSync('authoring/schemes/scriptoscope/scheme.rsrc'))
    .filter(e => e.id < -12288 || e.id > -12235);
  const icon = (id, art) => entries.push({ type: 'cicn', id, data: encodeCicn(art) });
  icon(-12288, new Raster(20, 8).set(0, 0, '#f00')
    .swatch(8, 1, '#0ff').swatch(8, 2, '#0f0').swatch(8, 3, '#0ff')
    .swatch(8, 4, '#f00').swatch(8, 5, '#00f'));
  icon(-12287, new Raster(kind === 'invalid' ? 9 : 8, 4).set(0, 0, '#f00')
    .swatch(1, 0, '#00f').swatch(2, 1, '#ff0').swatch(6, 3, '#00f'));
  if (kind !== 'absent') icon(-12272, new Raster(8, 4).set(0, 0, '#f00')
    .swatch(1, 0, '#fff').swatch(2, 1, '#00f').swatch(6, 3, '#fff'));
  function divider(art, cornerSize, tile) {
    icon(-12235, art);
    entries.push({ type: 'cinf', id: -12235, data: encodeCinf({
      cornerSize, sideThickness: 1, tileSides: Number(tile),
    }) });
  }
  if (kind === 'tile' || kind === 'extend') {
    const stripe = new Raster(7, 2);
    ['#00f', '#fff', '#f00', null, '#0f0', '#ff0', '#f0f'].forEach((color, x) => stripe.vline(x, 0, 2, color));
    divider(stripe, 2, kind === 'tile');
  } else if (kind === 'masked') {
    const stripe = new Raster(11, 3);
    ['#000', '#0f0', '#00f', '#ff0', '#f00', '#000', '#0f0', '#00f', '#f0f', '#f00', '#ff0']
      .forEach((color, x) => stripe.vline(x, 0, 3, color));
    for (const y of [0, 2]) stripe.swatch(1, y, '#0f0').swatch(8, y, '#f0f');
    divider(stripe, 3, true);
  } else if (kind === 'empty' || kind.startsWith('overlap')) {
    const colors = ['#f00', '#0f0', '#00f', '#ff0', '#f0f'];
    if (kind === 'empty') colors.push('#000');
    const stripe = new Raster(colors.length, 3);
    colors.forEach((color, x) => stripe.vline(x, 0, 3, color));
    stripe.set(3, 1, '#000').set(3, 2, '#0f0');
    divider(stripe, 3, kind !== 'overlap-extend');
  }
  return Buffer.from(writeResourceFork(entries));
}

// The rule is laid out under the menu's outline, which hides its first column
// and last two. Everything between must match, pixel for pixel.
async function checkDivider(rule, kind, scale, width, backdrop) {
  const { rgba, width: w, height: h } = decodePng(await rule.screenshot());
  const height = ['tile', 'extend', 'absent'].includes(kind) ? 2 : 3;
  assert.deepEqual([w, h], [width * scale, height * scale]);
  function expected(x, y) {
    if (kind === 'absent') return y === 0 ? 'ff0000' : '0000ff';
    if (kind === 'empty' || kind.startsWith('overlap')) {
      // A tiled middle with no positive repeat length shows the menu instead.
      const column3 = ['ffff00', '000000', '00ff00'][y];
      if (x < 3) return ['ff0000', '00ff00', '0000ff'][x];
      if (x >= width - 3) return kind === 'empty' ? column3 : '0000ff';
      return kind === 'overlap-extend' ? column3 : backdrop;
    }
    if (kind === 'masked') {
      // The middle row is an opaque control for the masked ends.
      if (x < 3) return ['000000', y === 1 ? '00ff00' : backdrop, '0000ff'][x];
      if (x >= width - 3) return y === 1 ? 'ff00ff' : backdrop;
      return ['ffff00', 'ff0000', '000000', '00ff00', '0000ff'][(x - 3) % 5];
    }
    const middle = kind === 'tile' ? ['ff0000', backdrop, '00ff00'] : ['ff0000'];
    return x < 2 ? ['0000ff', 'ffffff'][x] : middle[(x - 2) % middle.length];
  }
  for (let y = 0; y < h; y++) for (let x = scale; x < w - 2 * scale; x++) {
    const pos = (y * w + x) * 4;
    const color = expected(Math.floor(x / scale), Math.floor(y / scale));
    assert.equal(Buffer.from(rgba.subarray(pos, pos + 3)).toString('hex'), color,
      kind + ' at ' + scale + '×, ' + w + 'px, pixel ' + x + ',' + y);
  }
}

const rgb = color => color.match(/[0-9.]+/g).slice(0, 3).map(Number);

async function open(browser, options, query = '', first = 'Reference') {
  const context = await browser.newContext({ viewport: { width: 720, height: 480 }, ...options });
  const page = await context.newPage();
  // Count the image URLs and document listeners that outlive their desktop.
  await page.addInitScript(() => {
    const live = window.live = { urls: new Set(), listeners: new Set() };
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = blob => { const url = createObjectURL.call(URL, blob); live.urls.add(url); return url; };
    URL.revokeObjectURL = url => { live.urls.delete(url); revokeObjectURL.call(URL, url); };
    const ids = new WeakMap();
    let next = 0;
    [window, document].forEach((target, index) => {
      const { addEventListener, removeEventListener } = target;
      const key = (type, listener, options) => {
        if (!ids.has(listener)) ids.set(listener, ++next);
        return [index, type, ids.get(listener), !!(options?.capture ?? options)].join();
      };
      target.addEventListener = function (type, listener, options) {
        // An aborted signal or a one-shot event also ends a listener.
        if (listener && !options?.once && !options?.signal?.aborted) {
          const id = key(type, listener, options);
          live.listeners.add(id);
          options?.signal?.addEventListener('abort', () => live.listeners.delete(id));
        }
        return addEventListener.call(this, type, listener, options);
      };
      target.removeEventListener = function (type, listener, options) {
        if (listener) live.listeners.delete(key(type, listener, options));
        return removeEventListener.call(this, type, listener, options);
      };
    });
  });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('http://localhost/**', route =>
    route.fulfill({ path: served(route.request().url()) }));
  await page.goto(origin + '/examples/menu-bar/index.html' + query);
  const bar = page.locator('nav');
  const theme = page.locator('#theme');
  const ready = text => page.getByRole('status').filter({ hasText: text }).first().waitFor();
  await ready(first);
  // The catalog may arrive after the first scheme.
  await page.locator('#theme option[value="1984"]').waitFor({ state: 'attached' });
  return {
    context, page, errors, bar, theme, ready,
    file: bar.locator('summary').first(),
    scale: page.locator('#scale'),
    key: value => page.keyboard.press(value),
    focus: async label => assert.equal(await page.locator(':focus').textContent(), label),
    panel: () => page.locator('#titles, #dropdown, #separator').allTextContents(),
    done: () => page.waitForFunction(() => !document.querySelector('[role=status]').textContent.includes('Loading')),
    // Read actual browser pixels in the horizontal padding beside each label.
    async snapshot(scale) {
      const { rgba, width } = decodePng(await bar.screenshot());
      const xs = await bar.locator('summary').evaluateAll((nodes, scale) =>
        nodes.map(el => Math.round(el.getBoundingClientRect().x + 4 * scale)), scale);
      return [...xs, width - 16 * scale].map(x => {
        const pos = (10 * scale * width + x) * 4;
        return [...rgba.subarray(pos, pos + 3)];
      });
    },
  };
}

async function interaction(browser, name) {
  const { context, page, errors, bar, theme, ready, file, scale: zoom, key, focus, panel, done, snapshot } = await open(browser);
  for (const [id, label, base, selected, idleInk] of [
    ['reference', 'Reference', [244,240,230], [118,82,34], 'rgb(39, 37, 30)'],
    ['1984', '1984', [168,168,168], [56,111,188], 'rgb(60, 60, 71)'],
  ]) {
    await theme.selectOption(id);
    await ready(label);
    for (const scale of [1, 2]) {
      await zoom.selectOption(String(scale));
      await page.waitForFunction(s => document.querySelector('nav').offsetHeight === 20 * s, scale);
      await file.click();
      await page.setViewportSize({ width: scale === 1 ? 440 : 720, height: 480 });
      assert.deepEqual(await snapshot(scale), [selected, base, base]);
      assert.deepEqual(await bar.locator('summary').evaluateAll(nodes =>
        nodes.map(n => getComputedStyle(n).color)), ['rgb(255, 255, 255)', idleInk]);
      await key('ArrowRight');
      await focus('View');
      assert.equal(await page.locator('summary:focus span').evaluate(n => getComputedStyle(n).outlineStyle), 'dotted');
      const mark = await bar.locator('[data-action=pattern]').evaluate(n => getComputedStyle(n, '::before').content);
      assert.equal(mark, '""', 'check mark');
      assert.equal(await bar.locator('details[open] summary').textContent(), 'View');
      if (scale === 2) {
        for (const width of [375, 320]) {
          await page.setViewportSize({ width, height: 640 });
          const menu = await bar.locator('details[open] div').boundingBox();
          assert.ok(menu.x >= 0 && menu.x + menu.width <= width, 'menu fits ' + width);
          // A shrink-to-fit menu used to wrap labels one letter per line.
          assert.ok(await bar.locator('details[open] button span').evaluateAll(labels =>
            labels.every(label => label.getClientRects().length <= 2)));
          assert.ok((await page.locator('#workspace').boundingBox()).height > 200, 'Finder stays visible');
        }
        await page.setViewportSize({ width: 720, height: 480 });
      }
      await key('ArrowDown');
      await focus('Previous scheme');
      await key('ArrowUp');
      const pattern = page.locator('#pattern');
      const before = await pattern.isChecked();
      await key('Enter');
      await focus('View');
      assert.equal(await page.locator('output').textContent(), 'Desktop pattern');
      assert.equal(await pattern.isChecked(), !before);
      assert.equal(await bar.locator('[data-action=pattern]').getAttribute('aria-pressed'), String(!before));
      await pattern.setChecked(true);
      await bar.locator('summary').last().focus();
      await key('ArrowLeft');
      await key('Enter');
      await key('ArrowUp');
      await focus('Close Finder');
      // Hover and keyboard share one highlight. A finger doesn't hover.
      await bar.locator('[data-action=reset]').dispatchEvent('pointermove', { pointerType: 'touch', bubbles: true });
      await focus('Close Finder');
      await bar.locator('[data-action=reset]').hover();
      await focus('Reset position');
      // Clicking a rule keeps the menu open and the keyboard in it.
      await bar.locator('details[open] hr').click();
      await focus('Reset position');
      await key('Escape');
      await focus('File');
      assert.equal(await bar.locator('[open]').count(), 0);
    }
  }
  console.log(name, 'paint, resize and keyboard passed');

  await page.setViewportSize({ width: 1280, height: 780 });
  await zoom.selectOption('1');
  await done();
  await page.locator('footer [data-action=pattern]').click();
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundImage), 'none');
  await page.locator('#pattern').check();
  // The first click activates a classic window after using the settings.
  await page.locator('.icons').click();
  await page.getByRole('button', { name: 'Close window' }).click();
  await page.locator('.icons').waitFor({ state: 'hidden' });
  assert.equal(await page.locator(':focus').getAttribute('data-action'), 'show');
  // Commands that need the window are unavailable, and the keyboard skips them.
  await file.focus();
  await key('ArrowDown');
  await focus('Open Finder');
  await key('ArrowDown');
  await focus('Open Finder');
  assert.equal(await bar.locator('button:disabled').count(), 2);
  const [dim, ink] = await bar.locator('[data-action=hide], [data-action=show]').evaluateAll(nodes =>
    nodes.reverse().map(n => getComputedStyle(n).color));
  assert.notEqual(dim, ink);
  await bar.locator('details[open] div').click({ position: { x: 20, y: 58 } });
  await focus('Open Finder');
  await key('Enter');
  assert.equal(await page.locator('.icons').isVisible(), true);
  assert.equal(await bar.locator('button:disabled').count(), 0);
  await page.locator('footer [data-action=next]').click();
  await done();
  assert.equal(await theme.inputValue(), '1990');
  await page.locator('footer [data-action=previous]').click();
  await done();
  assert.equal(await theme.inputValue(), '1984');

  // Reset returns a dragged window. A click elsewhere closes the menu.
  const place = () => page.locator('#workspace > *').evaluate(el => { const { x, y } = el.getBoundingClientRect(); return [x, y]; });
  const home = await place();
  await page.mouse.move(home[0] + 200, home[1] + 14);
  await page.mouse.down();
  await page.mouse.move(home[0] + 260, home[1] + 60, { steps: 4 });
  await page.mouse.up();
  assert.notDeepEqual(await place(), home);
  await file.click();
  await bar.locator('[data-action=reset]').click();
  assert.deepEqual(await place(), home);
  await file.click();
  await page.locator('h1').click();
  assert.equal(await bar.locator('[open]').count(), 0);

  // Both pattern buttons report one state, and the strip shows it.
  const strip = page.locator('footer [data-action=pattern]');
  for (const id of ['1984', 'slimes']) {
    await theme.selectOption(id);
    await done();
    const looks = [];
    for (const on of [false, true]) {
      await page.locator('#pattern').setChecked(on);
      assert.equal(await strip.getAttribute('aria-pressed'), String(on));
      looks.push((await strip.screenshot()).toString('base64'));
    }
    assert.notEqual(looks[0], looks[1], id + ' strip state');
  }
  await theme.selectOption('1984');
  await done();
  const module = await page.evaluate(() => ['--module', '--pressed'].map(name => document.body.style.getPropertyValue(name)));
  assert.equal(await strip.evaluate(n => getComputedStyle(n).backgroundImage), module[1]);
  const raised = await page.evaluate(async () => {
    const { bufferToCanvas, composeBevelButton, loadOwnedTheme } = await import('@khawkins98/scriptoscope');
    const theme = await loadOwnedTheme('../../themes/1984', { source: 'scheme.sit' });
    const pixels = await composeBevelButton(theme, { minWidth: 40, height: 26, pressed: false });
    theme.dispose();
    return `url("${bufferToCanvas(pixels).toDataURL()}")`;
  });
  assert.equal(module[0], raised);
  assert.notEqual(module[0], module[1]);
  await page.locator('footer [data-action=next]').focus();
  await key('Tab');
  assert.equal(await page.locator('footer :focus').evaluate(n => getComputedStyle(n).outlineStyle), 'solid');
  assert.equal(await page.locator('figure img').first().evaluate(img => img.naturalWidth), 32, 'large icons first');

  // One unusable image costs only its own part of the desktop.
  const parts = await page.evaluate(async () => {
    const { loadOwnedTheme } = await import('@khawkins98/scriptoscope');
    const { readDesktop } = await import('./desktop.js');
    async function read(damage) {
      const theme = await loadOwnedTheme('../../themes/1984', { source: 'scheme.sit' });
      damage(theme.source);
      const { menu, icons, pattern, bevels } = await readDesktop(theme);
      theme.dispose();
      return [menu.bar.source, menu.dropdown.source, menu.divider.source, icons.filter(Boolean).length, !!pattern, !!bevels];
    }
    const element = (source, id) => Object.values(source.manifest.chromeElements).find(e => e.sourceCicnId === id);
    return {
      icon: await read(source => source.inspector.iconIndex.filter(i => i.id === -3999)
        .forEach(i => { i.url = 'data:image/png;base64,AAAA'; })),
      desktop: await read(source => { Object.values(source.manifest.patterns).find(p => p.sourcePpatId === 17).asset = 'missing.png'; }),
      divider: await read(source => { element(source, -12235).asset = 'missing.png'; }),
      bar: await read(source => { element(source, -12240).colorSamples = undefined; }),
    };
  });
  assert.deepEqual(parts.icon, ['artwork', 'artwork', 'artwork', 5, true, true]);
  assert.deepEqual(parts.desktop, ['artwork', 'artwork', 'artwork', 6, false, true]);
  assert.notEqual(parts.divider[2], 'artwork');
  assert.deepEqual(parts.divider.toSpliced(2, 1), ['artwork', 'artwork', 6, true, true]);
  assert.notEqual(parts.bar[0], 'artwork');
  assert.deepEqual(parts.bar.slice(1), ['artwork', 'artwork', 6, true, true]);

  await zoom.selectOption('2');
  await theme.selectOption('platinum-8');
  await done();
  assert.deepEqual(await panel(), ['Colors', 'Colors', 'Colors']);
  assert.doesNotMatch(await page.locator('[role=status]').textContent(), /Host menu bar/);
  assert.equal(await bar.evaluate(n => getComputedStyle(n).borderImageSource), 'none');
  await file.focus();
  await page.evaluate(() => {
    const field = document.querySelector('#theme');
    field.value = 'reference';
    window.pending = field.onchange();
    field.value = '';
    return field.onchange();
  });
  await page.evaluate(() => window.pending);
  await ready('Host appearance');
  assert.deepEqual(await panel(), ['Host', 'Host', 'Host']);
  await focus('File');
  assert.equal((await bar.boundingBox()).height, 40);
  assert.equal(await bar.evaluate(n => getComputedStyle(n).borderImageSource), 'none');
  // Superseded and replaced desktops release their windows and images.
  const idle = await page.evaluate(() => ({ urls: live.urls.size, listeners: live.listeners.size }));
  assert.equal(idle.urls, 0, 'object URLs after leaving a scheme');
  await page.evaluate(async () => {
    const field = document.querySelector('#theme');
    const loads = ['1984', 'animals', 'reference', '1990', ''].map(slug => { field.value = slug; return field.onchange(); });
    await Promise.all(loads);
  });
  assert.deepEqual(await page.evaluate(() => ({ urls: live.urls.size, listeners: live.listeners.size })), idle);
  // So does one whose styling fails.
  await page.evaluate(async () => {
    const field = document.querySelector('#theme'), { prototype } = HTMLCanvasElement, { toDataURL } = prototype;
    prototype.toDataURL = () => { throw new Error('canvas export failed'); };
    field.value = '1984';
    await field.onchange();
    prototype.toDataURL = toDataURL;
  });
  await ready('Load failed');
  assert.deepEqual(await page.evaluate(() => ({ urls: live.urls.size, listeners: live.listeners.size })), idle);
  // Replacing the window under the keyboard moves focus to the scheme list.
  await theme.selectOption('platinum-8');
  await done();
  await page.getByRole('button', { name: 'Close window' }).focus();
  await page.evaluate(() => { const field = document.querySelector('#theme'); field.value = '1984'; return field.onchange(); });
  assert.equal(await page.locator(':focus').getAttribute('id'), 'theme');
  // A page kept for the Back button keeps its desktop.
  const leave = persisted => page.evaluate(persisted => {
    dispatchEvent(new PageTransitionEvent('pagehide', { persisted }));
    return live.urls.size;
  }, persisted);
  assert.ok(await leave(true) > 0);
  assert.equal(await leave(false), 0);
  await page.route('**/scheme.sit', route => route.abort());
  await theme.selectOption('platinum-8');
  await ready('Load failed');
  assert.equal(await page.locator('#workspace img').count(), 0);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundImage), 'none');
  await file.focus();
  await key('Enter');
  await key('Tab');
  await focus('Open Finder');
  await key('Tab');
  await key('Tab');
  await key('Tab');
  await focus('View');
  assert.equal(await bar.locator('[open]').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
  console.log(name, 'commands, replacement, partial and host fallback passed');
}

// Appearance rules on hand-made data, where the collection has no example.
async function policy(browser, name) {
  const { context, page, errors } = await open(browser);
  const results = await page.evaluate(async () => {
    const { PixelBuffer } = await import('@khawkins98/scriptoscope');
    const { appearanceCss } = await import('./css.js');
    const black = [0, 0, 0], white = [255, 255, 255], gray = [88, 88, 88], mid = [128, 128, 128];
    const solid = (w, h, color) => { const p = new PixelBuffer(w, h); p.fillRect({ x: 0, y: 0, w, h }, ...color, 255); return p; };
    const plain = { fill: white, ink: black };
    function css(menu = plain, highlight = { fill: black, ink: white }, scale = 1) {
      return appearanceCss({ menu: {
        bar: { source: 'colors', surface: { fill: black }, title: plain, selectedTitle: plain },
        dropdown: { source: 'colors', surface: menu, selectedItem: highlight }, divider: { source: 'none' },
      } }, scale);
    }
    const checker = solid(2, 2, white);
    checker.fillRect({ x: 0, y: 0, w: 1, h: 2 }, ...black, 255);
    const border = { pixels: solid(9, 9, mid), corner: 3, tile: true };
    // Every column has its own shade, so an extended strip is easy to tell from a stretched one.
    const ramp = new PixelBuffer(9, 6);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) ramp.setPixel(x, y, 20 * x, 20 * y, 0, 255);
    return {
      // A swapped highlight must read too, even over paper that can't move.
      swaps: [[200, 150], [160, 150], [150, 150], [90, 100], [20, 0]].map(([ink, fill]) => {
        const paper = { fill: [fill, fill, fill], ink: [ink, ink, ink], border: { ...border, pixels: solid(9, 9, [fill, fill, fill]) } };
        return css(paper, { fill: paper.fill, ink: black });
      }),
      band: css({ fill: white, ink: black, border: { corner: 6, tile: true, pixels: (p => {
        p.fillRect({ x: 7, y: 0, w: 7, h: 6 }, ...black, 255); return p; })(solid(20, 20, white)) } }),
      tall: css({ fill: white, ink: black, border: { corner: 17, tile: true, pixels: (p => {
        for (let y = 5; y < 17; y += 2) p.fillRect({ x: 0, y, w: 40, h: 1 }, ...black, 255); return p; })(solid(40, 40, white)) } }),
      dark: css({ fill: black, ink: black }), gray: css({ fill: gray, ink: gray }),
      twins: css({ fill: white, ink: black }, { fill: white, ink: black }),
      // Lime and cyan are equally bright, yet plainly different.
      hues: css({ fill: [212, 255, 120], ink: black }, { fill: [0, 255, 255], ink: black }),
      covered: css({ fill: black, ink: black, pattern: solid(2, 2, white),
        border: { ...border, pixels: (p => { p.fillRect({ x: 3, y: 3, w: 3, h: 3 }, ...black, 0); return p; })(solid(9, 9, white)) } }),
      pushed: css({ fill: [137, 137, 137], ink: white }),
      patterned: css({ fill: white, ink: black, pattern: checker }, undefined, 2),
      quiet: css({ fill: white, ink: black, pattern: solid(2, 2, white) }),
      bordered: css({ fill: white, ink: black, border }), stretched: css({ fill: white, ink: black, border: { ...border, tile: false } }),
      strip: css({ fill: white, ink: black, border: { corner: 2, tile: false, pixels: ramp } }).menu,
      art: css({ fill: white, ink: black, border: { ...border, pixels: solid(9, 9, [40, 40, 40]), corner: 4 } }),
      badDrop: css({ fill: white, ink: black, shadow: gray }), drop: css({ fill: white, ink: black, shadow: mid }),
      sameDrop: css({ fill: white, ink: black, shadow: white }),
      soft: css({ fill: [200, 200, 200], ink: black, pattern: checker }),
      barArt: appearanceCss({ menu: { bar: { source: 'artwork', surface: { fill: white, border }, title: plain, selectedTitle: plain },
        dropdown: { source: 'none' }, divider: { source: 'none' } } }, 1),
      dim: css()['menu-dim'], names: Object.keys(css()),
    };
  });
  const outlined = css => (css['menu-shadow'] ?? '').split(',').length >= 8;
  for (const key of ['dark', 'gray', 'pushed']) {
    const css = results[key];
    assert.ok(contrastRatio(rgb(css['menu-ink']), rgb(css['menu-tile'])) >= 4.5, key);
  }
  assert.equal(results.pushed['menu-ink'], 'rgb(255 255 255)');
  assert.deepEqual([results.twins['highlight-tile'], results.twins['highlight-ink']], ['rgb(0 0 0)', 'rgb(255 255 255)']);
  for (const css of results.swaps) {
    assert.ok(contrastRatio(rgb(css['highlight-ink']), rgb(css['highlight-tile'])) >= 4.5, 'swapped label');
    assert.ok(Math.abs(rgb(css['highlight-tile'])[0] - rgb(css['menu-tile'])[0]) >= 24, 'swapped highlight');
  }
  assert.ok(outlined(results.band), 'art past the first middle column');
  assert.ok(outlined(results.tall), 'art taller than half a command');
  assert.equal(results.hues['highlight-tile'], 'rgb(0 255 255)');
  assert.ok(!outlined(results.covered), 'the clear body of a border is not behind the letters');
  assert.ok(outlined(results.patterned) && results.patterned['menu-shadow'].endsWith('2px 2px rgb(255 255 255)'));
  assert.ok(results.patterned['menu-tile'].endsWith('/ 4px 4px'));
  assert.ok(!outlined(results.quiet));
  assert.match(results.bordered.menu, / 3 \/ 3px repeat$/);
  assert.match(results.stretched.menu, / stretch$/);
  const strip = decodePng(Buffer.from(results.strip.match(/base64,([^"]+)/)[1], 'base64'));
  assert.deepEqual([strip.width, strip.height], [5, 5]);
  const across = Array.from({ length: 5 }, (_, i) => [strip.rgba[i * 4] / 20, strip.rgba[i * 20 + 1] / 20]);
  assert.deepEqual(across, [[0, 0], [1, 1], [2, 2], [7, 4], [8, 5]], 'an untiled border keeps both ends and one middle strip');
  assert.deepEqual([results.bordered['menu-frame'], results.dark['menu-frame']], ['0px', undefined]);
  assert.deepEqual([results.barArt['bar-line'], results.dark['bar-line']], ['0px', undefined]);
  assert.ok(outlined(results.art), 'dark art behind dark letters');
  assert.ok(results.soft['menu-shadow'].endsWith('rgb(200 200 200)'), 'the sampled paper is the first choice of outline');
  assert.equal(results.sameDrop['menu-shadow'], undefined);
  assert.equal(results.badDrop['menu-shadow'], undefined);
  assert.equal(results.drop['menu-shadow'], '1px 1px rgb(128 128 128)');
  // Halfway at a 1.8 gamma, not the plain average of 128.
  assert.equal(results.dim, 'rgb(145 145 145)');
  assert.ok(!results.names.some(name => /^(bar-ink|bar-shadow|(?!menu).*-dim)$/.test(name)), results.names.join());
  assert.deepEqual(errors, []);
  await context.close();
  console.log(name, 'appearance policy passed');
}

async function environments(browser, name) {
  // A missing, malformed or silent catalog doesn't hold up the first-party scheme.
  await Promise.all([{ status: 404 }, { json: { error: 1 } }, undefined].map(async answer => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('http://localhost/**', route => {
      const url = route.request().url();
      if (!url.endsWith('themes-manifest.json')) return route.fulfill({ path: served(url) });
      if (answer) return route.fulfill(answer);
    });
    await page.goto(origin + '/examples/menu-bar/index.html?theme=1984');
    await page.getByRole('status').filter({ hasText: 'Reference' }).waitFor();
    await page.locator('footer [data-action=next]').click();
    // Without the collection there are still the first-party schemes.
    assert.equal(await page.locator('#theme').inputValue(), 'bonn');
    await page.locator('summary').first().focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator(':focus').textContent(), 'Open Finder');
    assert.deepEqual(errors, []);
    await context.close();
  }));
  // Controls work before anything loads, and a late catalog keeps the visitor's choice.
  const slow = await browser.newContext();
  const page = await slow.newPage();
  const held = [];
  await page.route('http://localhost/**', async route => {
    const url = route.request().url();
    if (/themes-manifest\.json$|scheme\.rsrc$/.test(url)) await new Promise(go => held.push(go));
    await route.fulfill({ path: served(url) });
  });
  await page.goto(origin + '/examples/menu-bar/index.html?theme=1984');
  await page.locator('#pattern').click();
  assert.deepEqual(await page.locator('[data-action=pattern]').evaluateAll(nodes =>
    nodes.map(n => n.getAttribute('aria-pressed'))), ['false', 'false']);
  await page.locator('#theme').selectOption('');
  await page.locator('#theme').selectOption('reference');
  while (held.length < 3) await page.waitForTimeout(20);
  held.forEach(go => go());
  await page.locator('#theme option[value="1984"]').waitFor({ state: 'attached' });
  await page.getByRole('status').filter({ hasText: 'Reference' }).waitFor();
  assert.equal(await page.locator('#theme').inputValue(), 'reference');
  await slow.close();
  // The showcase names a first-party scheme by its folder, and gets the same name back.
  const ref = './authoring/schemes/castle';
  const own = await open(browser, {}, '?theme=' + encodeURIComponent(ref), 'Castle');
  assert.equal(await own.theme.inputValue(), 'castle');
  assert.equal(await own.page.locator('aside a').first().evaluate(a => new URL(a.href).searchParams.get('theme')), ref);
  await own.context.close();
  // A link opens its scheme once the catalog arrives.
  const linked = await open(browser, {}, '?theme=animals', /animals/i);
  assert.equal(await linked.theme.inputValue(), 'animals');
  // Its commands are outlined, except the ones that become unavailable.
  await linked.file.click();
  await linked.bar.locator('[data-action=hide]').click();
  await linked.file.click();
  assert.deepEqual(await linked.bar.locator('[data-action=show], [data-action=hide]').evaluateAll(nodes =>
    nodes.map(n => getComputedStyle(n).textShadow === 'none')), [false, true]);
  await linked.context.close();

  // A scheme's closed select keeps its arrow at every width, or gives way to the browser's own.
  const panel = await open(browser, {}, '?theme=slimes', 'slimes');
  const dressed = () => panel.page.locator('select').evaluateAll(nodes => nodes.map(n => 'face' in n.dataset));
  for (const [width, both] of [[720, true], [1280, true], [900, true], [320, true], [240, false], [1280, true]]) {
    await panel.page.setViewportSize({ width, height: 640 });
    await panel.page.waitForFunction(both => ('face' in document.querySelector('#theme').dataset) === both, both);
    assert.ok(await panel.page.locator('#theme').evaluate(n => n.offsetWidth <= n.parentElement.clientWidth), `select fits at ${width}`);
  }
  await panel.page.evaluate(() => { document.querySelector('#theme').selectedOptions[0].text += ' with a name that is far too long for the panel'; });
  await panel.page.locator('#scale').selectOption('2');
  await panel.done('slimes');
  assert.deepEqual(await dressed(), [false, true], 'long scheme name');
  await panel.page.emulateMedia({ media: 'print' });
  assert.notEqual(await panel.page.locator('#scale').evaluate(n => getComputedStyle(n).color), 'rgba(0, 0, 0, 0)', 'printed choice');
  await panel.context.close();

  if (name !== 'webkit') {
    // Slimes has no pressed bevel to show the state by itself.
    const forced = await open(browser, { forcedColors: 'active' }, '?theme=slimes', 'slimes');
    await forced.file.click();
    await forced.key('ArrowDown');
    const edges = await forced.page.evaluate(() => {
      const style = selector => getComputedStyle(document.querySelector(selector));
      return [style('details[open] div').outlineStyle, style('hr').borderTopStyle, style('nav button:focus').outlineStyle,
        style('footer [aria-pressed=true]').outlineStyle];
    });
    assert.deepEqual(edges, ['solid', 'solid', 'solid', 'none']);
    // The browser draws the selects itself, so their choice stays readable.
    assert.deepEqual(await forced.page.locator('select').evaluateAll(nodes =>
      nodes.map(n => getComputedStyle(n).backgroundImage)), ['none', 'none']);
    // Pressed and focused must each show, alone and together.
    const looks = [];
    for (const on of [false, true]) {
      await forced.page.locator('#pattern').setChecked(on);
      for (const action of ['show', 'next']) {
        await forced.page.locator(`footer [data-action=${action}]`).focus();
        await forced.key(action === 'next' ? 'Tab' : 'ArrowRight');
        // Computed styles don't show what forced colors paint, so read a pixel.
        const button = forced.page.locator('footer [data-action=pattern]');
        const { rgba, width } = decodePng(await button.screenshot());
        const pos = (5 * width + 5) * 4;
        looks.push(rgba.subarray(pos, pos + 3).join() + await button.evaluate(n => getComputedStyle(n).outlineStyle));
      }
    }
    assert.equal(new Set(looks).size, 4, 'strip states ' + looks);
    await forced.context.close();
  }
  if (name === 'chromium') {
    const touch = await open(browser, { hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
    const title = await touch.file.boundingBox();
    assert.ok(title.width >= 44);
    // The target extends below the bar while its menu is closed.
    await touch.page.touchscreen.tap(title.x + 10, title.y + 34);
    assert.equal(await touch.bar.locator('[open]').count(), 1);
    const rows = await touch.bar.locator('details[open] button').evaluateAll(nodes => nodes.map(n => n.offsetHeight));
    assert.ok(rows.every(height => height >= 40), 'touch rows ' + rows);
    await touch.context.close();
  }
  console.log(name, 'catalog failures, forced colors and touch passed');
}

// Expectations describe this bounded host policy, not classic Mac fidelity.
const expected = {
  bar: 'reference bonn brickworks castle new-year-2027 1138 1984 1990 animals beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
  menu: 'reference bonn brickworks castle new-year-2027 1138 1984 1990 animals beos-r503 crayon-os dolphin-som evolution monkey-paradise windows-31 windows-95',
  body: 'reference bonn brickworks castle new-year-2027 1984 1990 animals crayon-os dolphin-som evolution floppies monkey-paradise',
  desktop: 'reference bonn brickworks castle new-year-2027 1138 1984 1990 animals apple-lisa beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
  hostStrip: 'apple-lisa crayon-os slimes',
};
// Patterns quiet enough for plain lettering in at least one role.
const plainPatterns = ['1990', 'crayon-os', 'evolution'];
const colorRules = ['apple-platinum-2', 'black-platinum', 'platinum-8', 'slimes', 'system7-nostalgia-silver'];

/** Space from the Finder window to each edge of its desktop. A negative side is cut off. */
const room = () => {
  const desk = document.querySelector('#workspace'), { x, y } = desk.getBoundingClientRect();
  const box = desk.firstElementChild.getBoundingClientRect();
  return [box.x - x, box.y - y, x + desk.clientWidth - box.right, y + desk.clientHeight - box.bottom].map(Math.round);
};

async function catalog(browser, name, lane, lanes) {
  const { context, page, errors, theme, scale: zoom, file, key, focus, panel, done } = await open(browser);
  const ids = await theme.locator('option').evaluateAll(nodes => nodes.map(n => n.value).filter(Boolean));
  const dirs = readdirSync('themes', { withFileTypes: true }).filter(d => d.isDirectory());
  const own = firstPartySchemes().map(({ dir }) => dir === 'scriptoscope' ? 'reference' : dir);
  assert.deepEqual(ids.toSorted(), [...own, ...dirs.map(d => d.name)].sort());
  await page.setViewportSize({ width: 1280, height: 780 });
  for (const id of ids.filter((_, i) => i % lanes === lane)) {
    await theme.selectOption(id);
    for (const scale of [1, 2]) {
      await zoom.selectOption(String(scale));
      await done();
      await file.click();
      await key('ArrowDown');
      await focus('Open Finder');
      const result = await page.evaluate(async () => {
        const style = selector => getComputedStyle(document.querySelector(selector));
        const content = document.querySelector('#workspace > *').shadowRoot.querySelector('.scriptoscope-content');
        const icons = document.querySelectorAll('figure img');
        await Promise.all([...icons].map(i => i.decode()));
        const border = selector => style(selector).borderImageSource !== 'none';
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const label = (text, paper = text) => ({ ink: style(text).color, shadow: style(text).textShadow,
          pattern: style(paper).backgroundImage !== 'none', paper: style(paper).backgroundColor });
        return {
          bar: border('nav') && border('details[open] summary') && border('details:not([open]) summary'),
          menu: border('details[open] div') && border('nav button:focus'),
          menuOnly: border('details[open] div') && !border('nav button:focus'),
          highlight: [style('nav button:focus'), style('details[open] div')].map(s => s.backgroundColor + s.backgroundImage),
          selected: style('details[open] summary').textShadow,
          rows: [...document.querySelectorAll('details[open] div > *')].map(el => el.getBoundingClientRect().y),
          rule: box('hr').y, ruleHeight: box('hr').height,
          labels: [label('details:not([open]) summary'), label('details[open] summary'),
            label('nav [data-action=reset]', 'details[open] div'), label('nav button:focus')],
          body: getComputedStyle(content).backgroundImage !== 'none',
          desktop: style('body').backgroundImage !== 'none',
          hostStrip: style('footer button').backgroundImage === 'none',
          popups: await Promise.all(['theme', 'scale'].map(async id => {
            const select = document.getElementById(id), face = new Image();
            face.src = style('#' + id).backgroundImage.slice(5, -2);
            await face.decode();
            const { width, height } = select.getBoundingClientRect();
            return { current: select.dataset.face === select.selectedOptions[0].text, box: [width, height],
              face: [face.width, face.height], room: select.parentElement.clientWidth };
          })),
          icons: icons.length, width: content.offsetWidth, height: content.offsetHeight,
        };
      });
      for (const [role, set] of Object.entries(expected)) {
        assert.equal(result[role], set.split(' ').includes(id), id + ' ' + role);
      }
      const [titles, dropdown, divider] = await panel();
      const height = { '1138': 5, '1990': 7, animals: 7, 'apple-lisa': 5, 'crayon-os': 3,
        'dolphin-som': 4, evolution: 4, floppies: 6, 'monkey-paradise': 7 }[id] ?? 2;
      assert.equal(result.ruleHeight, height * scale, id + ' separator height');
      // Commands take 16px rows below the 20px bar and the separator takes one too.
      const palette = colorRules.includes(id);
      const top = 52 + 8 - (palette ? 0 : Math.floor(height / 2));
      assert.deepEqual(result.rows, [20, 36, top, 68].map(y => y * scale), id + ' rows');
      assert.equal(divider, palette ? 'Colors' : 'Artwork', id);
      // The panel labels a group with any artwork. Floppies mixes a painted
      // dropdown with a highlight in sampled colors.
      assert.equal(result.menuOnly, id === 'floppies', id + ' mixed menu');
      assert.equal(titles, result.bar ? 'Artwork' : 'Colors', id);
      assert.equal(dropdown, result.menu || result.menuOnly ? 'Artwork' : 'Colors', id);
      // The highlight is the focus indicator, so it can't look like its menu.
      assert.notEqual(result.highlight[0], result.highlight[1], id);
      for (const { ink, shadow, pattern, paper } of result.labels) {
        // Paper must carry the ink alone, or each letter gets an outline that does.
        const layers = shadow === 'none' ? [] : shadow.match(/rgb\([^)]+\)/g);
        const against = layers.length >= 8 ? layers.at(-1) : !pattern && paper;
        if (against) assert.ok(contrastRatio(rgb(ink), rgb(against)) >= 4.5, `${id} label ${ink} on ${against}`);
        else assert.ok(plainPatterns.includes(id), id + ' needs an outline');
      }
      // Evolution's open title crosses light border art. Crayon's stays clear.
      if (id === 'evolution') assert.ok(result.selected.split('rgb').length > 8, 'evolution title outline');
      if (id === 'crayon-os') assert.equal(result.selected, 'none');
      const count = { reference: 0, 'apple-platinum-2': 0, 'system7-nostalgia-silver': 0,
        'platinum-8': 5, slimes: 3 }[id] ?? 6;
      assert.equal(result.icons, count, id);
      // Every scheme draws both closed selects, unscaled and with the current choice.
      for (const { current, box, face, room } of result.popups) {
        assert.ok(current, id + ' pop-up label');
        assert.deepEqual(box, face, id + ' pop-up size');
        assert.ok(face[1] === 20 && face[0] <= room, id + ' pop-up fits');
      }
      // Contents narrow only where the frame leaves no room for them.
      const tight = scale === 2 && ['dolphin-som', 'evolution'].includes(id);
      assert.ok(tight ? result.width > 600 && result.width < 748 : result.width === 374 * scale, `${id} contents ${result.width}`);
      assert.equal(result.height, 192 * scale);
      const edges = await page.evaluate(room);
      assert.ok(Math.min(...edges) >= 0, `${id} window fits ${edges}`);
      await key('Escape');
      await focus('File');
    }
    // A phone, and a wide page too short for the deepest frames.
    await zoom.selectOption('1');
    for (const width of [390, 820, 1280]) {
      await page.setViewportSize({ width, height: 480 });
      await theme.evaluate(select => select.onchange());
      const edges = await page.evaluate(room);
      assert.ok(Math.min(...edges) >= 0, `${id} window fits ${width}: ${edges}`);
    }
    await page.setViewportSize({ width: 1280, height: 780 });
    console.log(name, id, 'desktop at both scales passed');
  }
  assert.deepEqual(errors, []);
  await context.close();
}

async function fixtures(browser, name, kinds) {
  const { context, page, errors, bar, theme, ready, file, scale: zoom, key, panel, done, snapshot } = await open(browser);
  const menu = bar.locator('details[open] div');
  for (const kind of kinds) {
    const body = menuFixture(kind);
    const path = '**/authoring/schemes/scriptoscope/scheme.rsrc';
    await theme.selectOption('');
    await done();
    await page.route(path, route => route.fulfill({ body }));
    await theme.selectOption('reference');
    await done();
    if (kind === 'invalid') {
      await ready('Host menu bar');
      assert.deepEqual(await panel(), ['Host', 'Host', 'Colors']);
    } else for (const scale of [1, 2]) {
      await zoom.selectOption(String(scale));
      await done();
      assert.deepEqual(await panel(), ['Colors', 'Colors', kind === 'absent' ? 'Colors' : 'Artwork']);
      await file.click();
      await key('ArrowDown');
      const cyan = [0, 255, 255];
      assert.deepEqual(await snapshot(scale), [[0, 0, 255], cyan, cyan]);
      const ink = await bar.locator('summary, details[open] button')
        .evaluateAll(labels => labels.map(n => getComputedStyle(n).color));
      // Green on cyan is too faint. It darkens but stays green.
      const green = 'rgb(0, 115, 0)', normal = kind === 'absent' ? green : 'rgb(0, 0, 255)';
      // Selected File and Open Finder, two ordinary commands, idle View.
      assert.deepEqual(ink, ['rgb(255, 255, 0)', 'rgb(255, 255, 0)', normal, normal, green]);
      // The transparent cell must reveal both backdrops as the menu resizes.
      for (const [width, backdrop] of [[155, 'ffffff'], [171, '00ffff']]) {
        await menu.evaluate((el, [width, color]) => {
          el.style.width = width + 'px';
          el.style.backgroundColor = color === 'ffffff' ? '' : '#' + color;
        }, [(width - 3) * scale, backdrop]);
        await checkDivider(menu.locator('hr'), kind, scale, width, backdrop);
      }
      await key('Escape');
    }
    await page.unroute(path);
  }
  assert.deepEqual(errors, []);
  await context.close();
  console.log(name, kinds.join(', '), 'separators passed');
}

const engines = process.argv.includes('--webkit') ? [webkit]
  : process.argv.includes('--firefox') ? [firefox]
  : process.argv.includes('--chromium-only') ? [chromium] : [chromium, firefox];
for (const engine of engines) {
  const browser = await engine.launch();
  const name = engine.name();
  try {
    // Separate contexts share no focus, routes or theme state.
    await Promise.all([
      interaction(browser, name),
      policy(browser, name),
      environments(browser, name),
      ...[0, 1, 2].map(lane => catalog(browser, name, lane, 3)),
      fixtures(browser, name, ['tile', 'extend', 'masked', 'empty']),
      fixtures(browser, name, ['absent', 'invalid', 'overlap-extend', 'overlap-tile']),
    ]);
  } finally {
    await browser.close();
  }
}
