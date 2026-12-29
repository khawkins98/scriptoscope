// From the checkout root after npm run build. No live server required.
// Chromium and Firefox by default, or pass --chromium-only or --webkit.
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import { decodePng } from '../../scripts/lib/png-decode.mjs';
import { parseResourceFork } from '../../tools/theme-loader/resource-fork.js';
import { contrastRatio, encodeCicn, encodeCinf, Raster, writeResourceFork } from '../../tools/theme-author/index.js';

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

async function open(browser) {
  const context = await browser.newContext({ viewport: { width: 720, height: 480 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('http://localhost/**', route =>
    route.fulfill({ path: '.' + new URL(route.request().url()).pathname }));
  await page.goto('http://localhost/examples/menu-bar/index.html');
  const bar = page.locator('nav');
  const theme = page.locator('#theme');
  const ready = text => page.getByRole('status').filter({ hasText: text }).first().waitFor();
  await ready('Reference');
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
      // Hover and keyboard share one highlight.
      await bar.locator('[data-action=reset]').hover();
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
  await key('Enter');
  assert.equal(await page.locator('.icons').isVisible(), true);
  assert.equal(await bar.locator('button:disabled').count(), 0);
  await page.locator('footer [data-action=next]').click();
  await done();
  assert.equal(await theme.inputValue(), '1990');
  await page.locator('footer [data-action=previous]').click();
  await done();
  assert.equal(await theme.inputValue(), '1984');

  // One unusable image costs only its own part of the desktop.
  const parts = await page.evaluate(async () => {
    const { loadOwnedTheme } = await import('@khawkins98/scriptoscope');
    const { readDesktop } = await import('./desktop.js');
    const { opaqueCicnIds } = await import('./menu.js');
    async function read(damage) {
      const theme = await loadOwnedTheme('../../themes/1984', { source: 'scheme.sit', opaqueCicnIds });
      damage(theme.source);
      const { menu, icons, pattern, bevels } = await readDesktop(theme);
      theme.dispose();
      return [menu.bar.source, menu.menu.source, menu.divider.source, icons.filter(Boolean).length, !!pattern, !!bevels];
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
  await page.route('**/scheme.sit', route => route.abort());
  await theme.selectOption('1984');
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

// Expectations describe this bounded host policy, not classic Mac fidelity.
const expected = {
  bar: 'reference 1138 1984 1990 animals beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
  menu: 'reference 1138 1984 1990 animals beos-r503 crayon-os dolphin-som evolution monkey-paradise windows-31 windows-95',
  body: 'reference 1984 1990 animals crayon-os dolphin-som evolution floppies monkey-paradise',
  desktop: 'reference 1138 1984 1990 animals apple-lisa beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
  hostStrip: 'apple-lisa crayon-os slimes',
};
// Patterns quiet enough for plain lettering in at least one role.
const plainPatterns = ['1990', 'crayon-os', 'evolution'];
const colorRules = ['apple-platinum-2', 'black-platinum', 'platinum-8', 'slimes', 'system7-nostalgia-silver'];

async function catalog(browser, name, lane, lanes) {
  const { context, page, errors, theme, scale: zoom, file, key, focus, panel, done } = await open(browser);
  const ids = await theme.locator('option').evaluateAll(nodes => nodes.map(n => n.value).filter(Boolean));
  const dirs = readdirSync('themes', { withFileTypes: true }).filter(d => d.isDirectory());
  assert.deepEqual(ids.toSorted(), ['reference', ...dirs.map(d => d.name)].sort());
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
          rows: [...document.querySelectorAll('details[open] div > *')].map(el => el.getBoundingClientRect().y),
          rule: box('hr').y, ruleHeight: box('hr').height,
          labels: [label('details:not([open]) summary'), label('details[open] summary'),
            label('nav [data-action=reset]', 'details[open] div'), label('nav button:focus')],
          body: getComputedStyle(content).backgroundImage !== 'none',
          desktop: style('body').backgroundImage !== 'none',
          hostStrip: style('footer button').backgroundImage === 'none',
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
      const count = { reference: 0, 'apple-platinum-2': 0, 'system7-nostalgia-silver': 0,
        'platinum-8': 5, slimes: 3 }[id] ?? 6;
      assert.equal(result.icons, count, id);
      assert.deepEqual([result.width, result.height], [374 * scale, 192 * scale]);
      await key('Escape');
      await focus('File');
    }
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
  : process.argv.includes('--chromium-only') ? [chromium] : [chromium, firefox];
for (const engine of engines) {
  const browser = await engine.launch();
  const name = engine.name();
  try {
    // Separate contexts share no focus, routes or theme state.
    await Promise.all([
      interaction(browser, name),
      ...[0, 1, 2].map(lane => catalog(browser, name, lane, 3)),
      fixtures(browser, name, ['tile', 'extend', 'masked', 'empty']),
      fixtures(browser, name, ['absent', 'invalid', 'overlap-extend', 'overlap-tile']),
    ]);
  } finally {
    await browser.close();
  }
}
