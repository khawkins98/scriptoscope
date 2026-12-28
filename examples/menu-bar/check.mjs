// From the checkout root after npm run build. No live server required.
import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';

for (const engine of [chromium, firefox]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 720, height: 480 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('http://localhost/**', route =>
      route.fulfill({ path: '.' + new URL(route.request().url()).pathname }));
    await page.goto('http://localhost/examples/menu-bar/index.html');
    const bar = page.locator('nav');
    const file = page.getByText('File', { exact: true });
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
        const [file, edit] = nav.querySelectorAll('summary');
        return [file, edit].map(el => sample(Math.round(el.getBoundingClientRect().x + 6 * scale)))
          .concat([sample(img.width - 16 * scale)]);
      }, { image, scale });
    };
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
        await focus('Edit');
        assert.equal(await bar.locator('details[open] summary').textContent(), 'Edit');
        await key('ArrowDown');
        await focus('Undo');
        await key('ArrowDown');
        await key('Enter');
        await focus('Edit');
        assert.equal(await page.locator('output').textContent(), 'Redo');
        await key('ArrowLeft');
        await key('Enter');
        await key('ArrowUp');
        await focus('Save');
        await key('Escape');
        await focus('File');
        assert.equal(await bar.locator('[open]').count(), 0);
        console.log(engine.name(), id, scale, 'paint, resize and keyboard passed');
      }
    }
    await theme.selectOption('platinum-8');
    await ready('No matching');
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
    assert.equal((await bar.boundingBox()).height, 20);
    assert.equal(await bar.evaluate(n => getComputedStyle(n).borderImageSource), 'none');
    await page.route('**/scheme.sit', route => route.abort());
    await theme.selectOption('1984');
    await ready('Load failed');
    await file.click();
    await key('Tab');
    await focus('New');
    await key('Tab');
    await key('Tab');
    await focus('Edit');
    assert.equal(await bar.locator('[open]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
