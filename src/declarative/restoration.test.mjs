import '../../tests/helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { OwnedMutations } = await import('./restoration.ts');

function mockEl() {
  const attrs = new Map();
  const classes = new Set();
  const styles = new Map();
  const syncClass = () => {
    const v = [...classes].join(' ');
    attrs.set('class', v);
  };
  const syncStyle = () => {
    const v = [...styles.entries()].map(([k, [val, pri]]) => `${k}: ${val}${pri ? ' !important' : ''};`).join(' ');
    attrs.set('style', v);
  };
  return {
    hasAttribute: k => attrs.has(k),
    getAttribute: k => attrs.get(k) ?? null,
    setAttribute: (k, v) => { attrs.set(k, String(v)); },
    removeAttribute: k => { attrs.delete(k); if (k === 'class') classes.clear(); if (k === 'style') styles.clear(); },
    classList: {
      contains: t => classes.has(t),
      toggle: (t, force) => {
        if (force) classes.add(t); else classes.delete(t);
        syncClass();
      },
    },
    style: {
      getPropertyValue: p => styles.get(p)?.[0] ?? '',
      getPropertyPriority: p => styles.get(p)?.[1] ?? '',
      setProperty: (p, val, pri = '') => { styles.set(p, [val, pri]); syncStyle(); },
      removeProperty: p => { styles.delete(p); syncStyle(); },
    },
  };
}

test('OwnedMutations preserves initial absence of style and class across repeated writes', () => {
  const el = mockEl();
  const m = new OwnedMutations();
  m.display(el, 'none');
  assert.equal(el.hasAttribute('style'), true);
  // A second write clearing display during forceRescan must not leave an empty style="" attribute.
  m.display(el, '');
  assert.equal(el.hasAttribute('style'), false);

  m.classToken(el, 'active', true);
  assert.equal(el.getAttribute('class'), 'active');
  m.classToken(el, 'active', false);
  assert.equal(el.hasAttribute('class'), false);
});
