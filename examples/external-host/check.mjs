// Run from the checkout root after npm run build.
import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';

const engines = process.argv.includes('--chromium-only') ? [chromium] : [chromium, firefox];
for (const engine of engines) {
  const browser = await engine.launch();
  try {
    for (const deviceScaleFactor of [1, 2]) {
      const page = await browser.newPage({ deviceScaleFactor });
      page.setDefaultTimeout(15000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.route('http://localhost/**', route => {
        const { pathname, search } = new URL(route.request().url());
        // Hold or reject a real completed candidate without changing the app.
        if (pathname === '/dist/renderer.js' && !search) {
          return route.fulfill({ contentType: 'text/javascript', body: `
            import { renderWindow as render } from './renderer.js?real';
            export * from './renderer.js?real';
            export async function renderWindow(...args) {
              const mode = window.mode;
              window.mode = null;
              const frame = await render(...args);
              if (mode === 'fail') throw Error('test failure');
              if (mode === 'hold') await new Promise(resolve => window.resume = resolve);
              return frame;
            }` });
        }
        return route.fulfill({ path: '.' + pathname });
      });
      for (const scheme of ['', '1984', 'platinum-8']) {
        await page.goto('http://localhost/examples/external-host/index.html?' + scheme);
        const field = page.locator('textarea');
        await page.locator('canvas').first().waitFor();
        await field.fill('My native note');
        await field.evaluate(el => {
          el.setSelectionRange(2, 7, 'backward');
          el.onblur = () => window.blurred = true;
        });
        const change = name => page.evaluate(async name => {
          const form = document.querySelector('form');
          form.elements[name].checked = !form.elements[name].checked;
          await form.onchange();
        }, name);
        const bounds = () => field.evaluate(el => {
          const body = el.getBoundingClientRect();
          const outer = el.parentElement.getBoundingClientRect();
          return [body.x - outer.x, body.y - outer.y, body.width, body.height];
        });
        const close = page.locator('#close');
        const layout = () => page.evaluate(async () => {
          const { getWindowGeometry } = await import('@khawkins98/scriptoscope');
          const frame = document.querySelector('#note').shadowRoot.firstElementChild;
          const geometry = getWindowGeometry(frame);
          const origin = frame.getBoundingClientRect();
          const button = document.querySelector('#close').getBoundingClientRect();
          return {
            geometry, size: [origin.width, origin.height],
            button: { x: button.x - origin.x, y: button.y - origin.y, w: button.width, h: button.height },
          };
        });
        const base = await bounds();
        const { geometry, size, button } = await layout();
        assert.deepEqual(size, [geometry.width, geometry.height]);
        assert.deepEqual(geometry.body, { x: base[0], y: base[1], w: 380, h: 174 });
        assert.deepEqual(button, geometry.widgets.find(w => w.role === 'close').rect);
        assert.deepEqual(base.slice(2), [380, 174]);
        if (scheme === '1984') assert.deepEqual(base.slice(0, 2), [24, 27]);
        if (scheme === 'platinum-8') assert.equal(await page.locator('canvas').count(), 2);
        await change('inactive');
        assert.equal(await close.innerText(), 'Close');
        await change('narrow');
        assert.equal((await bounds())[2], 190);
        await change('narrow');
        await change('inactive');
        await change('double');
        assert.deepEqual(await bounds(), base.map(n => n * 2));
        const scaled = await layout();
        assert.equal(scaled.geometry.scale, 2);
        for (const key of ['x', 'y', 'w', 'h']) assert.equal(scaled.button[key], button[key] * 2);
        assert.deepEqual(await field.evaluate(el => [
          !window.blurred && el === document.activeElement, el.value,
          el.selectionStart, el.selectionEnd, el.selectionDirection,
        ]), [true, 'My native note', 2, 7, 'backward']);
        await page.evaluate(() => document.querySelector('#shade').onclick());
        assert.equal(await page.locator('#shade').evaluate(el => el === document.activeElement), true);
        assert.equal((await layout()).geometry.body.h, 0);
        if (scheme === 'platinum-8') assert.equal(await page.locator('[part~=growbox]').count(), 0);
        await page.keyboard.type('X');
        await page.keyboard.press('Tab');
        assert.equal(await field.evaluate(el => el === document.activeElement), false);
        assert.equal(await field.inputValue(), 'My native note');
        assert.equal(await field.isVisible(), false);
        await page.getByText('Restore').click();
        await field.waitFor();
        assert.deepEqual(await bounds(), base.map(n => n * 2));

        const hold = async () => {
          await page.evaluate(() => { window.mode = 'hold'; window.resume = null; });
          const done = change('narrow');
          await page.waitForFunction(() => !!window.resume);
          return async () => {
            await page.evaluate(() => window.resume());
            await done;
          };
        };
        const release = await hold();
        assert.equal((await bounds())[2], 760);
        await change('narrow');
        await release();
        assert.equal((await bounds())[2], 760);
        await page.evaluate(() => { window.mode = 'fail'; });
        await change('double');
        assert.equal((await bounds())[2], 760);
        assert.match(await page.getByRole('status').innerText(), /failed/);
        assert.equal(await page.locator('[name=double]').isChecked(), true);
        await field.focus();
        await page.keyboard.press('Tab');
        assert.equal(await close.evaluate(el => el.matches(':focus-visible')), true);
        const focusedButton = await close.elementHandle();
        for (const setting of ['narrow', 'inactive', 'inactive', 'narrow']) {
          await change(setting);
          assert.equal(await focusedButton.evaluate(button =>
            button === document.activeElement && button.matches(':focus-visible')), true);
        }
        await focusedButton.dispose();
        const finish = await hold();
        await page.keyboard.press('Enter');
        await finish();
        assert.equal(await field.count(), 0);
        assert.equal(await page.getByRole('status').innerText(), 'Note closed.');
        console.log(engine.name(), deviceScaleFactor, scheme || 'Reference', 'passed');
      }
      // Built-in frames can collapse through a state or type without the flag.
      const collapsed = await page.evaluate(async () => {
        const { WindowManager, loadOwnedTheme, renderWindow, getWindowGeometry } = await import('@khawkins98/scriptoscope');
        const theme = await loadOwnedTheme('../../themes/platinum-8', { source: 'scheme.sit' });
        const size = { width: 380, height: 174, scale: 2 };
        const documents = [];
        for (const selector of [{ state: 'collapsed-active' }, { windowType: 'collapsed-document-window' }]) {
          const frame = await renderWindow(theme, { ...size, ...selector });
          documents.push(getWindowGeometry(frame).body);
        }
        const manager = new WindowManager();
        const host = await manager.add(theme, { ...size, windowType: 'side-floating-utility-window' });
        document.body.append(host);
        const readSide = () => getWindowGeometry(host.shadowRoot.querySelector('[part~=window]'));
        const expanded = readSide();
        await manager.applyState(host, { collapsed: true });
        const side = readSide();
        await manager.applyState(host, { collapsed: false });
        const restored = readSide();
        const direct = await renderWindow(theme, {
          ...size, windowType: 'side-floating-utility-window', state: 'collapsed-active',
        });
        const directBody = getWindowGeometry(direct).body;
        manager.dispose();
        host.remove();
        theme.dispose();
        return { documents, expanded, side, restored, directBody };
      });
      for (const body of collapsed.documents) assert.deepEqual([body.w, body.h], [760, 0]);
      // Track the current managed collapse separately from the direct state (#698).
      assert.deepEqual([collapsed.side.body.w, collapsed.side.body.h], [0, 0]);
      assert.deepEqual([collapsed.directBody.w, collapsed.directBody.h], [0, 348]);
      assert.deepEqual(collapsed.restored, collapsed.expanded);

      // Narrow layouts report the original rectangles, including collisions and overflow.
      const narrow = await page.evaluate(async () => {
        const { loadOwnedTheme, renderWindow, getWindowGeometry } = await import('@khawkins98/scriptoscope');
        const theme = await loadOwnedTheme('../../authoring/schemes/scriptoscope', { source: 'scheme.rsrc' });
        const cases = [];
        for (const width of [90, 65, 40]) {
          const frame = await renderWindow(theme, { title: 'Note', width, height: 174 });
          const layout = getWindowGeometry(frame);
          cases.push({ width: layout.width, ...Object.fromEntries(layout.widgets.map(w => [w.role, w.rect])) });
        }
        theme.dispose();
        return cases;
      });
      const [overlap, coincident, overflow] = narrow;
      assert.ok(overlap.zoom.x < overlap.close.x && overlap.zoom.x + overlap.zoom.w > overlap.close.x);
      assert.ok(coincident.close && coincident.collapse);
      assert.deepEqual(coincident.close, coincident.collapse);
      assert.equal(overflow.zoom.x, -2);
      assert.ok(overflow.close.x + overflow.close.w > overflow.width);
      // Managed repaints retain the root, while previous snapshots stay immutable.
      await page.evaluate(async () => {
        const { WindowManager, loadOwnedTheme, loadTheme, getWindowGeometry } = await import('@khawkins98/scriptoscope');
        const theme = await loadOwnedTheme('../../authoring/schemes/scriptoscope', { source: 'scheme.rsrc' });
        const manager = new WindowManager();
        const host = await manager.add(theme, { width: 280, scale: 2 }, { onClose() {} });
        document.body.append(host);
        const root = host.shadowRoot.querySelector('[part~=window]');
        const before = getWindowGeometry(root);
        await manager.applyState(host, { width: 310 });
        const after = getWindowGeometry(root);
        if (!root.isConnected || before.body.w !== 560 || after.body.w !== 620 ||
            getWindowGeometry(root.cloneNode()) !== null ||
            ![before, before.body, before.widgets, before.widgets[0], before.widgets[0].rect].every(Object.isFrozen)) {
          throw Error('Managed layout snapshot contract failed');
        }
        await manager.setOuterSize(host, { width: 400, height: 240 });
        const bounded = getWindowGeometry(root);
        await manager.applyState(host, { collapsed: true });
        const shaded = getWindowGeometry(root);
        await manager.applyState(host, { collapsed: false });
        const restored = getWindowGeometry(root);
        if (bounded.width !== 800 || bounded.height !== 480 || shaded.body.h !== 0 ||
            restored.width !== bounded.width || restored.height !== bounded.height) {
          throw Error('Scaled outer bounds did not survive shade and restore');
        }
        const plain = await loadTheme('../../authoring/schemes/scriptoscope', { source: 'scheme.rsrc' });
        // A theme without window artwork uses the CSS baseline.
        await manager.retheme({ ...plain, manifest: { ...plain.manifest, windowTypes: {} } });
        if (getWindowGeometry(root).widgets.length || host.shadowRoot.querySelector('[aria-label="Close window"]')) {
          throw Error('Stale Close button after retheme');
        }
        manager.dispose();
        host.remove();
        plain.dispose();
        theme.dispose();
      });
      await page.route('**/scheme.rsrc', route => route.abort());
      await page.goto('http://localhost/examples/external-host/index.html');
      await page.getByText(/Theme unavailable/).waitFor();
      await page.locator('textarea').fill('Still editable');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
