import { encodeRasterPng } from './encodeRasterPng.js';
import { displayRealizer } from './display-profile.js';
// Narrow browser path for picker previews: decode requested icon families only,
// then encode one chosen icon. Full chrome/inspector conversion waits for selection.
import { convertIcons } from './convert.js';
import { detectContainer, unwrapContainerOrWasmPayload } from './containers.js';

export async function loadKaleidoscopeIcon(bytes, ids, assetUrlFactory = iconDataUrl, displayProfile) {
  displayRealizer(displayProfile);
  const unwrapped = unwrapContainerOrWasmPayload(bytes, detectContainer(bytes));
  let fork;
  if (unwrapped.wasmBytes) {
    const { stuffItResourceFork } = await import('../sit-wasm/index.mjs');
    fork = await stuffItResourceFork(unwrapped.wasmBytes);
  } else {
    fork = unwrapped.fork;
  }
  const { assets, index } = convertIcons(fork, { ids, displayProfile });
  for (const id of ids) {
    const hit = index.find((entry) => entry.id === id && entry.size === 32)
      ?? index.find((entry) => entry.id === id);
    if (!hit) continue;
    const asset = assets.find((entry) => entry.path === `icons/${hit.file}`);
    if (asset) return await assetUrlFactory(asset.rgba, asset.width, asset.height, asset.path);
  }
  return null;
}

// A tiny self-contained PNG avoids global blob URL ownership. Picker tiles stay
// in the DOM in OFF mode, and dropping their DOM references releases the data.
async function iconDataUrl(rgba, width, height) {
  const canvas = typeof OffscreenCanvas !== 'undefined'
    ? new OffscreenCanvas(width, height) : document.createElement('canvas');
  const blob = await encodeRasterPng(canvas, rgba, width, height);
  const raw = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < raw.length; i += 0x8000) {
    binary += String.fromCharCode(...raw.subarray(i, i + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}
