// From the checkout root after npm run build. No live server required.
import { readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';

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
      divider: 'reference 1138 1984 1990 animals apple-lisa beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
      body: 'reference 1984 1990 animals crayon-os dolphin-som evolution floppies monkey-paradise',
      desktop: 'reference 1138 1984 1990 animals apple-lisa beos-r503 crayon-os dolphin-som evolution floppies monkey-paradise windows-31 windows-95',
      hostStrip: 'apple-lisa crayon-os slimes',
    };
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
            divider: style('hr').backgroundImage !== 'none',
            body: getComputedStyle(content).backgroundImage !== 'none',
            desktop: style('body').backgroundImage !== 'none',
            hostStrip: style('footer button').backgroundImage === 'none',
            icons: icons.length, width: content.offsetWidth, height: content.offsetHeight,
          };
        });
        for (const [role, ids] of Object.entries(expected)) {
          assert.equal(result[role], ids.split(' ').includes(id), id + ' ' + role);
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
    await ready('Host menu bar');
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
    console.log(engine.name(), 'commands, replacement, host fallback and Tab passed');
  } finally {
    await browser.close();
  }
}
