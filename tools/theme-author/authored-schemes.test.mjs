// Contracts shared by every first-party scheme. Keep artwork-specific recipes
// in the individual scheme tests so changing art doesn't duplicate this suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { checkScheme } from './check-scheme.js';
import { writeResourceFork } from './resource-fork-writer.js';
import { writeMacBinary, schemeFileName } from './macbinary.js';
import { pickerIconFork } from './picker-icon.js';
import { SYSTEM_PALETTE_256 } from './encode-icons.js';
import { FINDER_FOLDERS, TRASH_EMPTY, TRASH_FULL } from './finder-icons.js';
import { convertChrome, convertIcons } from '../theme-loader/convert.js';
import { parseResourceFork } from '../theme-loader/resource-fork.js';
import { unwrapToResourceFork } from '../theme-loader/containers.js';
import { decodeCicn } from '../theme-loader/decoders/cicn.js';
import { decodePpat } from '../theme-loader/decoders/ppat.js';
import { decodeWnd } from '../theme-loader/decoders/wnd.js';

const root = new URL('../../authoring/schemes/', import.meta.url);
const systemColours = new Set(SYSTEM_PALETTE_256.map((c) => c.join()));
const REFERENCE = 'scriptoscope';
const slugs = readdirSync(root, { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(new URL(`${e.name}/scheme.mjs`, root)))
  .map((e) => e.name).sort();

test('shared contracts include the Scriptoscope reference implementation', () => {
  assert.ok(slugs.includes(REFERENCE), 'missing Scriptoscope reference implementation');
});

const { resources: reference } = await (await import(new URL(`${REFERENCE}/scheme.mjs`, root).href)).buildScheme();

/** The cells of one wnd# edge as { code, w }. */
const cellsOf = (side) => side.slice(1).map((e, i) => ({ code: e.part, w: e.border - side[i].border }));
// Codes that grow, are skipped or are the plate itself; every other cell keeps its width (frameLayout's fixedTop).
const GIVES_WAY = new Set([0, 5, 8, 11, 12, 13, 14, 15, 16, 17, 18]);
const fixedWidth = (side) => cellsOf(side).filter((c) => !GIVES_WAY.has(c.code)).reduce((n, c) => n + c.w, 0);

// How much title room each window type must leave (docs/authoring-exotic-frames.md R6):
// the widest a window may need to be before it shows a 90px title.
const TITLE_PX = 90;
const TITLE_ROOM = [[-14336, 'document', 360], [-14324, 'movable modal', 260], [-14322, 'movable alert', 260], [-14304, 'utility', 210]];
// Finished art whose frames exceed FRAME_BYTES_LIMIT: correct but slow to redraw in
// classic Kaleidoscope (docs/authoring-a-scheme.md §4.8). Don't add to this list.
const SLOW_IN_CLASSIC = new Set(['bonn', 'brickworks']);
// A window this narrow must still draw a whole bottom edge.
const NARROW = 170;

for (const slug of slugs) {
  test(`${slug}: shared authoring contracts`, async (t) => {
    const dir = new URL(`${slug}/`, root);
    const meta = JSON.parse(readFileSync(new URL('meta.json', dir), 'utf8'));
    const { buildScheme } = await import(new URL('scheme.mjs', dir).href);
    const { resources } = await buildScheme();
    const fork = writeResourceFork(resources);
    const find = (type, id) => resources.find((r) => r.type === type && r.id === id);

    await t.test('builds without authoring warnings and loads through the runtime', () => {
      const { theme } = convertChrome(fork, { meta, source: 'scheme.rsrc' });
      const { errors, warnings } = checkScheme(resources, theme);
      assert.deepEqual(errors, []);
      // A new scheme should fit; see SLOW_IN_CLASSIC.
      const oversized = warnings.filter((w) => w.startsWith('frame image'));
      assert.deepEqual(warnings.filter((w) => !oversized.includes(w)), []);
      assert.equal(oversized.length > 0, SLOW_IN_CLASSIC.has(slug), oversized.join('\n') || `${slug} fits now; drop it from SLOW_IN_CLASSIC`);
      const parsed = parseResourceFork(fork);
      assert.equal(parsed.length, resources.length);
      // System heap and purgeable, as original schemes are; without it classic crashes (guide §4.8).
      assert.deepEqual(parsed.filter((r) => r.attributes !== 0x60).map((r) => `${r.type} ${r.id}`), []);
      assert.ok(theme.bodyBackground?.pattern, 'document body pattern is wired');
    });

    await t.test('pressed document strip matches close, zoom and collapse widget widths', () => {
      const rects = decodeWnd(find('wnd#', -14336).data).rectangles;
      const widths = [1, 2, 3].map((part) => {
        const { left, right } = rects.find((r) => r.part === part).rect;
        return right - left;
      });
      assert.equal(decodeCicn(find('cicn', -14330).data).width, widths.reduce((a, b) => a + b, 0));
    });

    await t.test('the utility pressed strip matches the utility window\'s own widgets', () => {
      const rects = decodeWnd(find('wnd#', -14304).data).rectangles;
      const widths = [1, 2, 3].map((part) => { const { left, right } = rects.find((r) => r.part === part).rect; return right - left; });
      // The web cuts utility widgets from the document strip (R24), so the close boxes must be the same size.
      const box = (id) => { const { rect } = decodeWnd(find('wnd#', id).data).rectangles.find((r) => r.part === 1); return [rect.right - rect.left, rect.bottom - rect.top]; };
      assert.deepEqual(box(-14304), box(-14336), 'utility and document close boxes');
      // The reference shows all three; the picture schemes save the room for the title.
      if (slug !== REFERENCE) assert.deepEqual(widths.slice(1), [0, 0], 'no zoom or collapse');
      assert.equal(decodeCicn(find('cicn', -14298).data).width, widths.reduce((a, b) => a + b, 0));
    });

    await t.test('a short title still shows in a modest window', () => {
      for (const [id, name, limit] of TITLE_ROOM) {
        const needs = fixedWidth(decodeWnd(find('wnd#', id).data).topSide) + TITLE_PX;
        assert.ok(needs <= limit, `${name}: a ${TITLE_PX}px title needs a ${needs}px window; the limit is ${limit}px`);
      }
    });

    await t.test('the bottom edge fits a narrow window', () => {
      for (const { type, id, data } of resources) {
        if (type !== 'wnd#') continue;
        const fixed = fixedWidth(decodeWnd(data).bottomSide);
        assert.ok(fixed <= NARROW, `wnd# ${id}: ${fixed}px of fixed bottom cells; skip spare template width with a code-0 cell instead`);
      }
    });

    await t.test('themes every control face the reference scheme themes', () => {
      const missing = reference.filter((r) => (r.type === 'cicn' || r.type === 'cinf') && !find(r.type, r.id));
      assert.deepEqual(missing.map((r) => `${r.type} ${r.id} ${r.name ?? ''}`), []);
    });

    // The reference scheme leaves Finder icons to the system.
    if (slug !== REFERENCE) await t.test('ships its own folders and Trash', () => {
      const missing = [...FINDER_FOLDERS.map(([id]) => id), TRASH_EMPTY, TRASH_FULL]
        .flatMap((id) => ['ICN#', 'icl8', 'icl4', 'ics#', 'ics8', 'ics4'].filter((type) => !find(type, id)).map((type) => `${type} ${id}`));
      assert.deepEqual(missing, [], 'see addFinderIcons (docs/authoring-a-scheme.md §6.6)');
    });

    await t.test('the picker icon stands alone in a small fork', () => {
      const icon = pickerIconFork(fork);
      assert.ok(icon.length < 4096, `${icon.length} bytes`);
      const planes = (bytes) => convertIcons(bytes, { ids: [-16455] }).assets.map((a) => [a.path, Buffer.from(a.rgba).toString('hex')]);
      assert.deepEqual(planes(icon), planes(fork));
    });

    await t.test('picker icon planes are masked and desktop pixels use the system palette', () => {
      const { index } = convertIcons(fork, { ids: [-16455] });
      assert.deepEqual(index.map((i) => i.type).sort(), ['icl4', 'icl8', 'ics4', 'ics8']);
      assert.ok(index.every((i) => i.masked));
      for (const type of ['ICN#', 'ics#']) assert.ok(find(type, -16455), `${type} -16455`);
      const desktop = decodePpat(find('ppat', 17).data);
      const pow2 = (n) => n > 0 && (n & (n - 1)) === 0;
      assert.ok(pow2(desktop.width) && pow2(desktop.height));
      for (let i = 0; i < desktop.rgba.length; i += 4) {
        const rgb = [...desktop.rgba.subarray(i, i + 3)].join();
        assert.ok(systemColours.has(rgb), `desktop colour ${rgb} is a system palette entry`);
      }
    });

    await t.test('committed resource fork matches the build and MacBinary round-trips', () => {
      assert.ok(Buffer.from(fork).equals(readFileSync(new URL('scheme.rsrc', dir))), `stale scheme.rsrc; run npm run author -- authoring/schemes/${slug}`);
      const bin = writeMacBinary({ name: schemeFileName(meta.name), resourceFork: fork });
      assert.deepEqual(unwrapToResourceFork(bin), fork);
    });
  });
}
