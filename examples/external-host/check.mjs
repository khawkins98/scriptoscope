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
      const documents = await page.evaluate(async () => {
        const { loadOwnedTheme, renderWindow, getWindowGeometry } = await import('@khawkins98/scriptoscope');
        const theme = await loadOwnedTheme('../../themes/platinum-8', { source: 'scheme.sit' });
        const size = { width: 380, height: 174, scale: 2 };
        const documents = [];
        for (const selector of [{ state: 'collapsed-active' }, { windowType: 'collapsed-document-window' }]) {
          const frame = await renderWindow(theme, { ...size, ...selector });
          documents.push(getWindowGeometry(frame).body);
        }
        theme.dispose();
        return documents;
      });
      for (const body of documents) assert.deepEqual([body.w, body.h], [760, 0]);

      // Pair renderer scale with DPR for the side-utility cases (#698).
      await checkSideUtilities(page, deviceScaleFactor);

      // Borders can change with shading or an empty title (#711).
      await checkChangingBorders(page, deviceScaleFactor);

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

async function checkChangingBorders(page, scale) {
  const { results, heights } = await page.evaluate(async scale => {
    const { WindowManager, loadOwnedTheme, renderWindow, getWindowGeometry } = await import('@khawkins98/scriptoscope');
    const results = [];
    for (const [id, source, windowType, shadedType] of [
      ['1138', 'scheme.rsrc', 'document-window', 'collapsed-document-window'],
      ['animals', 'scheme.sit', 'titled-utility-window', 'collapsed-titled-utility'],
    ]) {
      const theme = await loadOwnedTheme('../../themes/' + id, { source });
      const paint = async options => {
        const frame = await renderWindow(theme, { title: 'Note', width: 300, height: 174, scale, ...options });
        // The root's CSS size comes from the geometry. Compare with the painted bitmap.
        const { width, height } = frame.querySelector('canvas');
        return { layout: getWindowGeometry(frame), painted: [width * scale, height * scale] };
      };
      const shade = { windowType, collapsed: true };
      const expanded = await paint({ windowType });
      const shaded = await paint(shade);
      // Naming the shaded type as well still gives the same frame.
      const named = await paint({ ...shade, windowType: shadedType });
      // The guide's outer width fit, for both forms.
      const fitted = [];
      for (const options of [{ windowType }, shade]) {
        const { width, body } = (await paint({ ...options, width: 400 })).layout;
        fitted.push((await paint({ ...options, width: 400 - (width - body.w) / scale })).layout.width);
      }
      const manager = new WindowManager();
      const host = await manager.add(theme, { title: 'Note', width: 300, height: 174, scale, windowType });
      document.body.append(host);
      const read = () => getWindowGeometry(host.shadowRoot.querySelector('[part~=window]'));
      await manager.setOuterSize(host, { width: 400, height: 240 });
      const managed = [read()];
      for (const collapsed of [true, false]) {
        await manager.applyState(host, { collapsed });
        managed.push(read());
      }
      manager.dispose();
      host.remove();
      theme.dispose();
      results.push({ id, expanded, shaded, named, fitted, managed });
    }
    const theme = await loadOwnedTheme('../../themes/platinum-8', { source: 'scheme.sit' });
    const heights = [];
    for (const title of ['Note', '']) {
      const frame = await renderWindow(theme, { title, width: 300, height: 174, scale, windowType: 'titled-utility-window' });
      heights.push(getWindowGeometry(frame).height);
    }
    theme.dispose();
    return { results, heights };
  }, scale);
  for (const { id, expanded, shaded, named, fitted, managed } of results) {
    assert.deepEqual(named, shaded, id);
    for (const { layout, painted } of [expanded, shaded]) {
      assert.deepEqual(painted, [layout.width, layout.height], id);
      assert.equal(layout.body.w, 300 * scale, id);
      assert.equal(layout.widgets.length, 3, id);
      for (const { rect } of layout.widgets) {
        assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.w <= layout.width && rect.y + rect.h <= layout.height, id);
      }
    }
    assert.equal(shaded.layout.body.h, 0, id);
    // These schemes were chosen because the widths differ. Replace one if it stops.
    assert.notEqual(shaded.layout.width, expanded.layout.width, id);
    assert.deepEqual(fitted, [400 * scale, 400 * scale], id);
    assert.deepEqual(managed.map(layout => layout.width), Array(3).fill(400 * scale), id);
    assert.equal(managed[0].height, 240 * scale, id);
    assert.ok(managed[1].height < managed[0].height, id);
    assert.deepEqual(managed[2], managed[0], id);
  }
  assert.equal(heights[0] - heights[1], 2 * scale);
}

async function checkSideUtilities(page, scale) {
  const palette = await page.evaluateHandle(async scale => {
    const { WindowManager, loadOwnedTheme, getWindowGeometry } = await import('@khawkins98/scriptoscope');
    const theme = await loadOwnedTheme('../../themes/platinum-8', { source: 'scheme.sit' });
    const options = { title: 'Note', width: 380, height: 174, scale, windowType: 'side-floating-utility-window' };
    const manager = new WindowManager();
    const host = await manager.add(theme, options);
    const field = document.createElement('textarea');
    field.value = 'Draft';
    host.append(field);
    document.body.append(host);
    manager.setPosition(host, 40, 40);
    const read = () => getWindowGeometry(host.shadowRoot.querySelector('[part~=window]'));
    return { theme, options, manager, host, field, read };
  }, scale);
  const expanded = await palette.evaluate(p => p.read());
  assert.deepEqual([expanded.width, expanded.height], [399 * scale, 183 * scale]);
  const collapse = page.getByRole('button', { name: 'Collapse window' });
  for (const action of ['keyboard', 'pointer']) {
    await palette.evaluate(p => p.manager.applyState(p.host, { collapsed: true }));
    const shaded = await palette.evaluate(p => p.read());
    assert.deepEqual([shaded.width, shaded.height, shaded.body.w, shaded.body.h],
      [15 * scale, expanded.height, 0, 174 * scale]);
    const button = await collapse.boundingBox();
    const frame = await page.locator('[part~=window]').boundingBox();
    assert.deepEqual([frame.width, frame.height, button.y - frame.y],
      [shaded.width, shaded.height, 170 * scale]);
    assert.equal(await page.locator('textarea').isVisible(), false);
    if (action === 'keyboard') await collapse.press('Enter');
    else await collapse.click();
    await page.locator('textarea').waitFor();
    assert.deepEqual(await palette.evaluate(p => p.read()), expanded);
    assert.ok(await palette.evaluate(p => p.host.firstElementChild === p.field && p.field.value === 'Draft'));
  }

  await palette.evaluate(async ({ manager, host, theme, options }) => {
    manager.dispose();
    host.remove();
    const { renderWindow, loadOwnedTheme, getWindowGeometry, WindowManager } = await import('@khawkins98/scriptoscope');
    if (options.scale === 2) {
      // A height bound applies both on initial shade and when resized while shaded.
      const bounded = new WindowManager();
      const side = await bounded.add(theme, options, {}, { collapsed: true, outerSize: { height: 100 } });
      document.body.append(side);
      const read = () => getWindowGeometry(side.shadowRoot.querySelector('[part~=window]'));
      const checkRestore = async (width, height) => {
        const shaded = read();
        const { x, y, w, h } = shaded.widgets.find(widget => widget.role === 'collapse').rect;
        if (side.getBoundingClientRect().height !== height || shaded.height !== height ||
            shaded.width !== 30 || x < 0 || y < 0 || x + w > shaded.width || y + h > shaded.height) {
          throw Error(JSON.stringify({ width, height, shaded }));
        }
        await bounded.applyState(side, { collapsed: false });
        const restored = read();
        if (restored.width !== width || restored.height !== height) {
          throw Error(JSON.stringify({ width, height, restored }));
        }
      };
      await checkRestore(798, 200);
      await bounded.applyState(side, { collapsed: true });
      await bounded.setOuterSize(side, { width: 300, height: 120 });
      await checkRestore(600, 240);
      bounded.dispose();
      side.remove();
    }
    for (const scheme of ['platinum-8', 'apple-platinum-2', '1138']) {
      const recipe = scheme === '1138';
      const source = scheme === 'platinum-8' ? theme :
        await loadOwnedTheme('../../themes/' + scheme, { source: recipe ? 'scheme.rsrc' : 'scheme.sit' });
      const render = async change => getWindowGeometry(await renderWindow(source, { ...options, ...change }));
      for (const state of ['active', 'inactive']) {
        const expanded = await render({ state });
        const type = { windowType: 'collapsed-side-floating-utility-window' };
        const shaded = { state: 'collapsed-' + state };
        const flag = { collapsed: true };
        const selectors = recipe ? [flag] : [
          flag, type, shaded, { ...type, ...flag }, { ...shaded, ...flag },
          { ...type, ...shaded }, { ...type, ...shaded, ...flag },
        ];
        for (const selector of selectors) {
          const frame = await render({ state, ...selector });
          const { x, y, w, h } = frame.widgets.find(widget => widget.role === 'collapse').rect;
          if (frame.height !== expanded.height || (recipe ? frame.width >= expanded.width : frame.width !== 15 * options.scale) ||
              frame.body.w !== 0 || frame.body.h !== options.height * options.scale ||
              x < 0 || y < 0 || x + w > frame.width || y + h > frame.height) {
            throw Error(JSON.stringify({ scheme, state, selector, frame }));
          }
        }
      }
      source.dispose();
    }
  });
  await palette.dispose();
}
