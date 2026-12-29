// From the checkout root after npm run build. No live server required.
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

async function checkDivider(rule, kind, scale, width, backdrop) {
  const { rgba, width: w, height: h } = decodePng(await rule.screenshot());
  const height = ['tile', 'extend', 'absent'].includes(kind) ? 2 : 3;
  assert.deepEqual([w, h], [width * scale, height * scale]);
  function expected(x, y) {
    if (kind === 'absent') return y === 0 ? 'ff0000' : '0000ff';
    if (kind === 'empty' || kind.startsWith('overlap')) {
      // End placement and the M = 0 fallback are host choices.
      const column3 = ['ffff00', '000000', '00ff00'][y];
      if (x < 3) return ['ff0000', '00ff00', '0000ff'][x];
      if (kind === 'empty') return x < width - 2 ? column3 : ['ff00ff', '000000'][x - width + 2];
      if (x >= width - 3) return ['0000ff', column3, 'ff00ff'][x - width + 3];
      return kind === 'overlap-tile' ? backdrop : column3;
    }
    if (kind === 'masked') {
      // The middle row is an opaque control for both masked ends.
      if (x < 3) return ['000000', y === 1 ? '00ff00' : backdrop, '0000ff'][x];
      if (x >= width - 3) return [y === 1 ? 'ff00ff' : backdrop, 'ff0000', 'ffff00'][x - width + 3];
      return ['ffff00', 'ff0000', '000000', '00ff00', '0000ff'][(x - 3) % 5];
    }
    return row[x];
  }
  const middle = kind === 'tile' ? ['ff0000', backdrop, '00ff00'] : ['ff0000'];
  const row = ['0000ff', 'ffffff', ...Array.from({ length: width - 4 }, (_, i) => middle[i % middle.length]),
    'ffff00', 'ff00ff'];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const pos = (y * w + x) * 4;
    const color = expected(Math.floor(x / scale), Math.floor(y / scale));
    assert.equal(Buffer.from(rgba.subarray(pos, pos + 3)).toString('hex'), color,
      kind + ' at ' + scale + '×, ' + w + 'px, pixel ' + x + ',' + y);
  }
}

const engines = process.argv.includes('--webkit') ? [webkit] : [chromium, firefox];
for (const engine of engines) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 720, height: 480 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('http://localhost/**', route =>
      route.fulfill({ path: '.' + new URL(route.request().url()).pathname }));
    await page.goto('http://localhost/examples/menu-bar/index.html');
    const bar = page.locator('nav');
    const file = bar.locator('summary').first();
    const theme = page.locator('#theme');
    const ready = text => page.getByRole('status').filter({ hasText: text }).first().waitFor();
    const key = value => page.keyboard.press(value);
    const focus = async label => assert.equal(await page.locator(':focus').textContent(), label);
    const snapshot = async scale => {
      // Read actual browser pixels in the horizontal padding beside each label.
      const image = (await bar.screenshot()).toString('base64');
      return bar.evaluate(async (nav, { image, scale }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + image;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const sample = x => [...ctx.getImageData(x, 10 * scale, 1, 1).data].slice(0, 3);
        const [file, view] = nav.querySelectorAll('summary');
        return [file, view].map(el => sample(Math.round(el.getBoundingClientRect().x + 6 * scale)))
          .concat([sample(img.width - 16 * scale)]);
      }, { image, scale });
    };
    await ready('Reference');
    for (const [id, label, base, selected] of [
      ['reference', 'Reference', [244,240,230], [118,82,34]],
      ['1984', '1984', [168,168,168], [56,111,188]],
    ]) {
      await theme.selectOption(id);
      await ready(label);
      for (const scale of [1, 2]) {
        await page.locator('#scale').selectOption(String(scale));
        await page.waitForFunction(s => document.querySelector('nav').offsetHeight === 20 * s, scale);
        await file.click();
        await page.setViewportSize({ width: scale === 1 ? 440 : 720, height: 480 });
        assert.deepEqual(await snapshot(scale), [selected, base, base]);
        assert.deepEqual(await bar.locator('summary').evaluateAll(nodes =>
          nodes.map(n => getComputedStyle(n).color)), [
          'rgb(255, 255, 255)', id === '1984' ? 'rgb(0, 0, 0)' : 'rgb(39, 37, 30)',
        ]);
        await key('ArrowRight');
        await focus('View');
        assert.equal(await bar.locator('details[open] summary').textContent(), 'View');
        if (scale === 2) {
          await page.setViewportSize({ width: 375, height: 640 });
          const menu = await bar.locator('details[open] div').boundingBox();
          assert.ok(menu.x + menu.width <= 375);
          // A shrink-to-fit menu used to wrap labels one letter per line.
          assert.ok(await bar.locator('details[open] button span').evaluateAll(labels =>
            labels.every(label => label.getClientRects().length <= 3)));
          await page.setViewportSize({ width: 720, height: 480 });
        }
        await key('ArrowDown');
        await focus('Previous scheme');
        await key('ArrowUp');
        await key('Enter');
        await focus('View');
        assert.equal(await page.locator('output').textContent(), 'Toggle desktop pattern');
        await key('ArrowLeft');
        await key('Enter');
        await key('ArrowUp');
        await focus('Close Finder');
        await key('Escape');
        await focus('File');
        assert.equal(await bar.locator('[open]').count(), 0);
        console.log(engine.name(), id, scale, 'paint, resize and keyboard passed');
      }
    }
    // Expectations describe this bounded host policy, not classic Mac fidelity.
    const expected = {
      bar: 'reference 1138 1984 animals beos-r503 crayon-os floppies monkey-paradise windows-31 windows-95',
      menu: 'reference 1138 1984 1990 animals beos-r503 crayon-os evolution monkey-paradise windows-31 windows-95',
      body: 'reference 1984 1990 animals crayon-os dolphin-som evolution floppies monkey-paradise',
      desktop: 'reference 1138 1984 1990 animals apple-lisa beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
      hostStrip: 'apple-lisa crayon-os slimes',
    };
    const colorRules = ['apple-platinum-2', 'black-platinum', 'platinum-8', 'slimes', 'system7-nostalgia-silver'];
    const panel = () => page.locator('#titles, #dropdown, #separator').allTextContents();
    const catalog = await theme.locator('option').evaluateAll(nodes => nodes.map(n => n.value).filter(Boolean));
    const dirs = readdirSync('themes', { withFileTypes: true }).filter(d => d.isDirectory());
    assert.deepEqual(catalog.toSorted(), ['reference', ...dirs.map(d => d.name)].sort());
    await page.setViewportSize({ width: 1280, height: 780 });
    const done = () => page.waitForFunction(() => !document.querySelector('[role=status]').textContent.includes('Loading'));
    for (const id of catalog) {
      await theme.selectOption(id);
      for (const scale of [1, 2]) {
        await page.locator('#scale').selectOption(String(scale));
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
          return {
            bar: border('nav') && border('details[open] summary') && border('details:not([open]) summary'),
            menu: border('details[open] div') && border('nav button:focus'),
            barOnly: border('nav') && !border('details[open] summary') && !border('details:not([open]) summary'),
            menuOnly: border('details[open] div') && !border('nav button:focus'),
            focus: style('nav button:focus span').outlineStyle,
            ruleHeight: document.querySelector('hr').offsetHeight,
            labels: ['details:not([open]) summary span', 'nav [data-action=reset] span'].map(selector =>
              [style(selector).color, style(selector).backgroundColor]),
            body: getComputedStyle(content).backgroundImage !== 'none',
            desktop: style('body').backgroundImage !== 'none',
            hostStrip: style('footer button').backgroundImage === 'none',
            icons: icons.length, width: content.offsetWidth, height: content.offsetHeight,
          };
        });
        for (const [role, ids] of Object.entries(expected)) {
          assert.equal(result[role], ids.split(' ').includes(id), id + ' ' + role);
        }
        const [titles, dropdown, divider] = await panel();
        if (divider !== 'Host') {
          const height = { '1138': 5, '1990': 7, animals: 7, 'apple-lisa': 5, 'crayon-os': 3,
            'dolphin-som': 4, evolution: 4, floppies: 6, 'monkey-paradise': 7 }[id] ?? 2;
          assert.equal(result.ruleHeight, height * scale, id + ' separator height');
        }
        if (id === 'floppies') assert.ok(['Artwork', 'Host'].includes(divider));
        else assert.equal(divider, colorRules.includes(id) ? 'Colors' : 'Artwork', id);
        // The panel labels a group with any artwork. Two groups mix a
        // painted background with labels or highlights in sampled colors.
        assert.equal(result.barOnly, id === '1990', id + ' mixed bar');
        assert.equal(result.menuOnly, id === 'floppies', id + ' mixed menu');
        assert.equal(titles, result.bar || result.barOnly ? 'Artwork' : 'Colors', id);
        assert.equal(dropdown, result.menu || result.menuOnly ? 'Artwork' : 'Colors', id);
        assert.notEqual(result.focus, 'none', id);
        if (['animals', 'monkey-paradise', 'crayon-os'].includes(id)) {
          for (const [ink, paper] of result.labels) {
            const rgb = color => color.match(/[0-9.]+/g).map(Number);
            const [r, g, b, alpha = 1] = rgb(paper);
            for (const bg of [0, 255]) {
              const backing = [r, g, b].map(v => v * alpha + bg * (1 - alpha));
              assert.ok(contrastRatio(rgb(ink), backing) >= 4.5, id + ' patterned label ' + ink + ' on ' + paper);
            }
          }
        }
        const count = { reference: 0, 'apple-platinum-2': 0, 'system7-nostalgia-silver': 0,
          'platinum-8': 5, slimes: 3 }[id] ?? 6;
        assert.equal(result.icons, count, id);
        assert.deepEqual([result.width, result.height], [374 * scale, 192 * scale]);
        await key('Escape');
        await focus('File');
      }
      console.log(engine.name(), id, 'desktop at both scales passed');
    }
    await theme.selectOption('1984');
    await done();
    await page.locator('footer [data-action=pattern]').click();
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundImage), 'none');
    await page.locator('#pattern').check();
    // The first click activates a classic window after using the settings.
    await page.locator('.icons').click();
    await page.getByRole('button', { name: 'Close window' }).click();
    await page.locator('.icons').waitFor({ state: 'hidden' });
    await page.locator('footer [data-action=show]').click();
    assert.equal(await page.locator('.icons').isVisible(), true);
    await page.locator('footer [data-action=next]').click();
    await done();
    assert.equal(await theme.inputValue(), '1990');
    await page.locator('footer [data-action=previous]').click();
    await done();
    assert.equal(await theme.inputValue(), '1984');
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
    await key('Escape');
    // Keep the crop on the pixel grid as the open menu changes width.
    await page.addStyleTag({ content: 'nav details div { padding: 0 } nav button { height: 60px } nav hr { margin: 0 }' });
    const menu = bar.locator('details[open] div');
    for (const kind of ['tile', 'extend', 'masked', 'empty', 'absent', 'invalid', 'overlap-extend', 'overlap-tile']) {
      const body = menuFixture(kind);
      const path = '**/authoring/schemes/scriptoscope/scheme.rsrc';
      await page.route(path, route => route.fulfill({ body }));
      await theme.selectOption('reference');
      await done();
      if (kind === 'invalid') {
        await ready('Host menu bar');
        assert.deepEqual(await panel(), ['Host', 'Host', 'Colors']);
      } else for (const scale of [1, 2]) {
        await page.locator('#scale').selectOption(String(scale));
        await done();
        assert.deepEqual(await panel(), ['Colors', 'Colors', kind === 'absent' ? 'Colors' : 'Artwork']);
        await file.click();
        await key('ArrowDown');
        const cyan = [0, 255, 255];
        assert.deepEqual(await snapshot(scale), [[0, 0, 255], cyan, cyan]);
        const ink = await bar.locator('summary span, details[open] button span')
          .evaluateAll(labels => labels.map(n => getComputedStyle(n).color));
        const normal = kind === 'absent' ? 'rgb(0, 0, 0)' : 'rgb(0, 0, 255)';
        // Selected File and Open Finder, two ordinary commands, idle View.
        assert.deepEqual(ink, ['rgb(255, 255, 0)', 'rgb(255, 255, 0)', normal, normal, 'rgb(0, 0, 0)']);
        // The transparent cell must reveal both backdrops as the menu resizes.
        for (const [width, backdrop] of [[155, 'ffffff'], [171, '00ffff']]) {
          await menu.evaluate((el, [width, color]) => {
            el.style.width = width + 'px';
            el.style.backgroundColor = color === 'ffffff' ? '' : '#' + color;
          }, [width * scale, backdrop]);
          await checkDivider(menu.locator('hr'), kind, scale, width, backdrop);
        }
        await key('Escape');
      }
      await page.unroute(path);
      await theme.selectOption('');
      await done();
    }
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'commands, replacement, host fallback and Tab passed');
  } finally {
    await browser.close();
  }
}
