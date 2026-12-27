import '../tests/helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { loadPushButtonFace } = await import('./controls.ts');

test('button faces select signed identities across owners; labels and unsigned aliases do not supply art', async (t) => {
  const previous = { Image: globalThis.Image, document: globalThis.document };
  t.after(() => Object.assign(globalThis, previous));
  const loaded = [];
  globalThis.Image = class {
    naturalWidth = 1;
    naturalHeight = 1;
    async decode() { loaded.push(this.src); }
  };
  globalThis.document = { createElement: () => ({ getContext: () => ({
    drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray([1, 2, 3, 255]) }),
  }) }) };
  const base = { baseUrl: '/base', manifest: { chromeElements: {
    'push-button-active': { asset: 'base.png', sourceCicnId: -10239 },
  } } };
  const child = { baseUrl: '/child', base, manifest: { chromeElements: {
    'cicn--10239': { asset: 'child.png', sourceCicnId: -10239 },
  } } };
  await loadPushButtonFace(child, 'active');
  assert.deepEqual(loaded, ['/child/child.png']);

  child.manifest.chromeElements['push-button-active'] = { asset: 'named-child.png' };
  await loadPushButtonFace(child, 'active');
  assert.equal(loaded.at(-1), '/child/child.png');
  delete child.manifest.chromeElements['push-button-active'];
  child.manifest.chromeElements['cicn--10239'].authorLabel = 'Solo Menu Background';
  await loadPushButtonFace(child, 'active');
  assert.equal(loaded.at(-1), '/child/child.png');

  delete child.manifest.chromeElements['cicn--10239'].authorLabel;
  child.manifest.chromeElements['menu-background'] = child.manifest.chromeElements['cicn--10239'];
  delete child.manifest.chromeElements['cicn--10239'];
  await loadPushButtonFace(child, 'active');
  assert.equal(loaded.at(-1), '/child/child.png');
  delete child.manifest.chromeElements['menu-background'];
  child.manifest.chromeElements['push-button-active'] = { asset: 'named-child.png' };
  await loadPushButtonFace(child, 'active');
  // push-button.md PB5–PB7: an unsigned author/name alias is not a typed
  // source identity. The declared archive/base environment reaches the base.
  assert.equal(loaded.at(-1), '/base/base.png');
  delete child.manifest.chromeElements['push-button-active'];
  await loadPushButtonFace(child, 'active');
  assert.equal(loaded.at(-1), '/base/base.png');

  base.manifest.chromeElements = {};
  base.base = child; // Truly missing face in a cycle still terminates.
  assert.equal(await loadPushButtonFace(child, 'active'), null);
});

test('public raw sprite loaders clone returned PixelBuffers so caller mutation cannot poison cached theme rasters', async (t) => {
  const { composeDisclosure, composeGrowBox } = await import('./controls.ts');
  const previous = { Image: globalThis.Image, document: globalThis.document };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.Image = class { naturalWidth = 1; naturalHeight = 1; async decode() {} };
  globalThis.document = { createElement: () => ({ getContext: () => ({
    drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray([10, 20, 30, 255]) }),
  }) }) };
  const theme = {
    baseUrl: '/clone-guard',
    manifest: {
      chromeElements: {
        push: { asset: 'push.png', sourceCicnId: -10239 },
        disc: { asset: 'disc.png', sourceCicnId: -10111 },
        grow: { asset: 'grow.png', sourceCicnId: -14333 },
      },
    },
  };
  for (const load of [
    () => loadPushButtonFace(theme, 'active'),
    () => composeDisclosure(theme, { direction: 'right' }),
    () => composeGrowBox(theme),
  ]) {
    const first = await load();
    first.setPixel(0, 0, 250, 0, 0, 255);
    const second = await load();
    assert.deepEqual(second.getPixel(0, 0), [10, 20, 30, 255]);
  }
});
