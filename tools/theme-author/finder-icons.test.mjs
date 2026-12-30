import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINDER_FOLDERS, EMBLEMS, TRASH_EMPTY, TRASH_FULL } from './finder-icons.js';
import { resourceCollector } from './assemble-scheme.js';
import { writeResourceFork } from './resource-fork-writer.js';
import { convertIcons } from '../theme-loader/convert.js';

const SCHEMES = ['bonn', 'brickworks', 'castle', 'new-year-2027'];
const PLANES = ['ICN#', 'icl8', 'icl4', 'ics#', 'ics8', 'ics4'];
const ids = [...FINDER_FOLDERS.map(([id]) => id), TRASH_EMPTY, TRASH_FULL];

test('emblems fit the folder at both sizes', () => {
  for (const [, name, key] of FINDER_FOLDERS) {
    if (!key || key === 'system') continue;
    for (const [size, max] of [[32, 11], [16, 7]]) {
      const rows = EMBLEMS[key][size];
      assert.ok(rows.length <= max && rows[0].length <= max, `${name} ${size}`);
      assert.equal(new Set(rows.map((r) => r.length)).size, 1, `${name} ${size}: ragged rows`);
    }
  }
});

for (const slug of SCHEMES) {
  const { resources, addFrom } = resourceCollector();
  (await import(new URL(`../../authoring/schemes/${slug}/finder-icons.mjs`, import.meta.url).href)).build(addFrom(slug));
  const data = (type, id) => resources.find((r) => r.type === type && r.id === id)?.data;

  test(`${slug}: every Finder icon is a complete family that decodes masked`, () => {
    for (const id of ids) for (const type of PLANES) assert.ok(data(type, id), `${type} ${id}`);
    assert.equal(resources.length, ids.length * PLANES.length);
    const { index } = convertIcons(writeResourceFork(resources));
    assert.equal(index.length, ids.length * 4);
    assert.ok(index.every((i) => i.masked));
  });

  test(`${slug}: no two Finder icons look alike, even in black and white`, () => {
    for (const type of PLANES) {
      const seen = new Map();
      for (const id of ids) {
        const key = Buffer.from(data(type, id)).toString('hex');
        assert.ok(!seen.has(key), `${type} ${id} is identical to ${seen.get(key)}`);
        seen.set(key, id);
      }
    }
  });
}
