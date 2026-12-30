// Independent acceptance checks for "Promoted select" (PS1 to PS8) in docs/spec/engine/popup-button.md.
// The face is compared with popup-button-model.mjs, never with what composePopupButton returns.
import { test, expect, draw, unpack, problem, expectNone, theme, expectLabel } from './popup-button-page.mjs';
import { STATES, IDS } from './popup-button-model.mjs';
import * as cases from './popup-button-cases.mjs';

const { forkOf, SPLIT, ONE_PIECE, ICON_BODY, labelled, markers, cicn, cinf, unique, wide } = cases;
const split = STATES.flatMap(state => labelled(state));
// The same text sections as push buttons, and a scheme that has neither kind of button.
const PUSH = new Map([[IDS.disabled.text, -10240], [IDS.normal.text, -10239], [IDS.pressed.text, -10238]]);
const push = split.filter(r => PUSH.has(r.id)).map(r => ({ ...r, id: PUSH.get(r.id) }));
const nothing = [cicn(5, unique(3, 3, 9))];
const normalArt = ['text', 'arrow', 'glyph'].map(role => `cicn:${IDS.normal[role]}`), pushArt = `cicn:${PUSH.get(IDS.normal.text)}`;
/** The split artwork with one geometry record of a state replaced. */
const record = (state, data) => split.map(r => r.type === 'cinf' && r.id === IDS[state].text ? { ...r, ...data } : r);

/** Runs in the page. One select at a time, at a whole-pixel position. */
async function installSelects(entry) {
  const { promoteControl, promoteGuardedControl, restoreControl } = await import(entry);
  const { api, load, open, pack } = window.popup;
  const canvasOf = face => face?.matches('canvas') ? face : face?.querySelector('canvas');
  const pixels = canvas => canvas ? pack({ width: canvas.width, height: canvas.height, data: canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data }) : null;
  addEventListener('unhandledrejection', event => window.selects.unhandled.push(String(event.reason)));
  const s = window.selects = {
    unhandled: [],
    /** `within` is where the select sits: '' or 'fieldset' or 'legend' of a disabled fieldset.
     * `parentCss` styles its parent, and `rules` is a page stylesheet. */
    create({ texts, selected = 0, disabled = false, within = '', css = '', parentCss = '', rules = '' }) {
      const holder = document.createElement('div');
      holder.style.cssText = `position: absolute; left: 20px; top: 20px; ${css}`;
      holder.innerHTML = '<form><fieldset style="border: 0; margin: 0; padding: 0"><legend style="padding: 0"></legend><p style="margin: 0"></p></fieldset></form>';
      const native = document.createElement('select');
      native.name = 'choice'; native.setAttribute('aria-label', 'Choice'); native.setAttribute('style', 'width: 123px; color: green');
      texts.forEach((text, i) => native.add(new Option(text, `v${i}`, i === selected, i === selected)));
      native.disabled = disabled;
      const parent = holder.querySelector(within === 'legend' ? 'legend' : 'p'), fieldset = holder.querySelector('fieldset');
      fieldset.disabled = !!within; parent.style.cssText += parentCss; parent.append(native);
      holder.append(Object.assign(document.createElement('style'), { textContent: rules })); document.body.append(holder);
      s.now = { holder, parent, native, fieldset, form: holder.firstChild, before: native.outerHTML, life: new AbortController() };
      return native;
    },
    promote: (theme, guarded) => guarded ? promoteGuardedControl(s.now.native, theme, s.now.life.signal, () => true) : promoteControl(s.now.native, theme),
    restore: () => restoreControl(s.now.native),
    choose(i) { s.now.native.selectedIndex = i; s.now.native.dispatchEvent(new Event('change', { bubbles: true })); },
    /** Promote a new select and read it. A rejection is `{ error }`. */
    async mount({ theme: spec, guarded, fresh, disposed, ...rest }) {
      const theme = await (fresh ? load : open)(spec);
      s.create(rest); s.now.theme = theme;
      if (disposed) theme.dispose();
      try { await s.promote(theme, guarded); } catch (error) { return { ...s.read(), error: error?.name ?? String(error) }; }
      return s.read();
    },
    remove() { s.now.life.abort(); restoreControl(s.now.native); s.now.holder.remove(); },
    read() {
      const { native, parent, before, form } = s.now, wrapper = native.closest('.scriptoscope-select');
      const untouched = native.outerHTML === before && native.parentNode === parent && parent.children.length === 1;
      if (!wrapper) return { wrapper: null, untouched };
      const outer = wrapper.getBoundingClientRect(), round = v => Math.round(v * 1000) / 1000;
      const place = el => { const r = el.getBoundingClientRect(); return [r.x - outer.x, r.y - outer.y, r.width, r.height].map(round); };
      const faces = [...wrapper.children].filter(child => child !== native), face = faces[0], canvas = canvasOf(face);
      return { untouched, wrapper: [outer.width, outer.height].map(round), select: place(native), art: canvas && place(canvas), canvas: pixels(canvas), text: face?.textContent,
        rendering: canvas && getComputedStyle(canvas).imageRendering, wrappers: form.querySelectorAll('.scriptoscope-select').length, faces: faces.length,
        attributes: face && [face.classList.contains('scriptoscope-button'), face.getAttribute('aria-hidden'), face.tabIndex, face.getAttribute('aria-label')],
        value: new FormData(form).get('choice'), cursor: getComputedStyle(native).cursor };
    },
    /** What the push button composer paints for this theme: the face that PS2 keeps. */
    async pushFace(spec, label, disabled) {
      const face = await api.interactiveButton(await open(spec), { label, disabled });
      return { canvas: pixels(canvasOf(face)), text: face.textContent };
    },
  };
}

/** Everything that differs from the face the contract asks for, or null. */
function popupIssue(seen, fork, state, text, height = 24) {
  if (!seen?.wrapper) return seen?.error ?? 'not promoted';
  const expected = expectLabel(fork, state, { label: text }), { width } = expected, issues = [];
  const same = (name, actual, wanted) => { if (JSON.stringify(actual) !== JSON.stringify(wanted)) issues.push(`${name} ${JSON.stringify(actual)} instead of ${JSON.stringify(wanted)}`); };
  same('artwork', seen.canvas && problem(unpack(seen.canvas), expected), null);
  same('wrapper', seen.wrapper, [width, height]);
  same('artwork place', seen.art, [0, Math.floor((height - 20) / 2), width, 20]);
  same('select place', seen.select, [0, 0, width, height]);
  same('wrappers and faces', [seen.wrappers, seen.faces], [1, 1]);
  // PS6 keeps today's name on the hidden face. Only the picture loses the arrow character.
  same('face', seen.attributes, [true, 'true', -1, `${text}  ▾`]);
  if (!['pixelated', 'crisp-edges'].includes(seen.rendering)) issues.push(`image-rendering ${seen.rendering}`);
  return issues.length ? issues.join('; ') : null;
}
/** The same for the push button face, against `reference` from the push button composer. */
function pushIssue(seen, reference) {
  if (!seen?.wrapper) return seen?.error ?? 'not promoted';
  if (reference.wrapper && String(seen.wrapper) !== String(reference.wrapper)) return `wrapper ${seen.wrapper} instead of ${reference.wrapper}`;
  if (seen.wrappers !== 1 || seen.faces !== 1) return `${seen.wrappers} wrappers and ${seen.faces} faces`;
  if (!reference.canvas) return seen.canvas ? 'artwork instead of the plain button' : seen.text === reference.text ? null : `text ${seen.text}`;
  return seen.canvas ? problem(unpack(seen.canvas), unpack(reference.canvas)) : 'no artwork';
}

const read = page => page.evaluate(() => window.selects.read());
const mount = (page, spec) => page.evaluate(spec => window.selects.mount(spec), spec);
const remove = page => page.evaluate(() => window.selects.remove());
/** Wait for a repaint. */
const settles = (page, issue, label) => expect.poll(async () => issue(await read(page)), { message: label, timeout: 3000 }).toBeNull();
const pushFace = (page, spec, text, disabled = false) => page.evaluate(([spec, label, disabled]) => window.selects.pushFace(spec, label, disabled), [spec, `${text}  ▾`, disabled]);
/** The same with the wrapper of a scheme that never had another face. It replaces the current select. */
async function freshPush(page, text, disabled = false, spec = theme(push)) {
  const reference = await pushFace(page, spec, text, disabled), { wrapper } = await mount(page, { theme: spec, texts: [text], disabled });
  await remove(page);
  return { ...reference, wrapper };
}

for (const mode of ['source', 'built']) {
  const check = (title, body) => test(`${mode}: ${title}`, mode === 'built' ? ({ builtPopup }) => run(builtPopup, body) : ({ sourcePopup }) => run(sourcePopup, body));
  async function run(page, body) {
    if (!await page.evaluate(() => !!window.selects)) await page.evaluate(installSelects, mode === 'built' ? '/dist/declarative.js' : '/src/declarative/index.ts');
    try {
      await body(page);
      expect(await page.evaluate(() => window.selects.unhandled), 'unhandled rejections').toEqual([]);
    } finally { await page.evaluate(() => { window.releaseHeldImages(); window.selects.unhandled = []; if (window.selects.now?.holder.isConnected) window.selects.remove(); }); }
  }

  check('PS1 PS4-PS6: the face is the pop-up button in the effective state, in a wrapper of 24 pixels', async page => {
    const rows = [], forks = { 'split labels': split, 'split edges': SPLIT['solid bodies, single and repeated edges'], 'split patterns': SPLIT['patterns from the control and from the near corners'], 'one-piece': ONE_PIECE };
    const places = [['enabled', 'normal', {}], ['disabled', 'disabled', { disabled: true }], ['in a disabled fieldset', 'disabled', { within: 'fieldset' }], ['in the first legend of one', 'normal', { within: 'legend' }]];
    for (const [kind, resources] of Object.entries(forks)) for (const [place, state, options] of places) for (const text of ['A', '', 'AAAA AAAA']) {
      const fork = forkOf(resources), seen = await mount(page, { theme: theme(fork), texts: ['AAA', text], selected: 1, guarded: text === '', ...options });
      rows.push([`${kind}, ${place}, "${text}"`, popupIssue(seen, fork, state, text)]);
      await remove(page);
    }
    expect(rows).toHaveLength(48);
    expectNone(rows, 'faces');
  });

  check('PS5 PS5a PS6 PS8: the native select takes every press on the wrapper, and a press does not repaint', async page => {
    const fork = forkOf(split), spec = { theme: theme(fork), texts: ['AAAA'] };
    // An inherited line height may make the wrapper taller, never move the art off its center.
    for (const css of ['font: 16px/45px serif', 'font: 9px/9px serif']) {
      const seen = await mount(page, { ...spec, css });
      expect.soft(seen.wrapper[1], css).toBeGreaterThanOrEqual(24);
      expect.soft(popupIssue(seen, fork, 'normal', 'AAAA', seen.wrapper[1]), css).toBeNull();
      await remove(page);
    }
    // PS5a: the width comes from the artwork, also where the parent stretches its children.
    for (const parentCss of ['display: grid; width: 300px', 'display: flex; flex-direction: column; width: 300px']) {
      expect.soft(popupIssue(await mount(page, { ...spec, parentCss }), fork, 'normal', 'AAAA'), parentCss).toBeNull();
      await remove(page);
    }
    // A stylesheet `width` has no effect. A `min-width` widens the wrapper, not the artwork.
    expect.soft(popupIssue(await mount(page, { ...spec, rules: '.scriptoscope-select { width: 300px }' }), fork, 'normal', 'AAAA'), 'stylesheet width').toBeNull();
    await remove(page);
    const wider = await mount(page, { ...spec, rules: '.scriptoscope-select { min-width: 120px }' });
    expect.soft({ wrapper: wider.wrapper, art: wider.art?.slice(1), select: wider.select }, 'stylesheet min-width').toEqual({ wrapper: [120, 24], art: [2, 66, 20], select: [0, 0, 120, 24] });
    await remove(page);
    const narrow = await mount(page, { ...spec, texts: ['A'.repeat(30)], parentCss: 'width: 200px', rules: 'canvas { max-width: 100% }' });
    // Browsers may round a scaled canvas to a fraction of a pixel.
    expect.soft({ canvas: narrow.canvas?.width, wrapper: Math.round(narrow.wrapper[0]), art: narrow.art && [narrow.art[0], narrow.art[2]].map(Math.round) }, 'a long face in a narrow parent').toEqual({ canvas: 274, wrapper: 200, art: [0, 200] });
    await remove(page);
    for (const sizing of ['border-box', 'content-box']) {
      const padded = await mount(page, { ...spec, rules: `* { box-sizing: ${sizing} } .scriptoscope-select { padding: 5px 9px }` }), [width, height] = padded.wrapper;
      expect.soft({ wrapper: width, art: padded.art, select: padded.select }, `padding with ${sizing}`).toEqual({ wrapper: 66 + 18, art: [9, Math.floor((height - 20) / 2), 66, 20], select: [0, 0, width, height] });
      const reached = await page.evaluate(() => { // the corners of the artwork and its arrow
        const { native } = window.selects.now, r = native.closest('.scriptoscope-select').querySelector('canvas').getBoundingClientRect();
        return [[0.5, 0.5], [r.width - 0.5, 0.5], [0.5, r.height - 0.5], [r.width - 0.5, r.height - 0.5], [r.width - 11, r.height / 2]].map(([x, y]) => document.elementFromPoint(r.x + x, r.y + y) === native);
      });
      expect.soft(reached, `presses on the artwork with ${sizing}`).toEqual(Array(5).fill(true));
      await remove(page);
    }
    // WebKit rounds a native select's corners by default, and a page may do so in any browser.
    const seen = await mount(page, { ...spec, rules: 'select { border-radius: 12px }' }), [width, height] = seen.wrapper;
    expect(popupIssue(seen, fork, 'normal', 'AAAA')).toBeNull();
    // What is on the screen, not only in the canvas. Clear pixels show the white page.
    const shot = await page.screenshot({ clip: { x: 20, y: 20, width, height } });
    const off = await page.evaluate(async ([png, face]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), canvas = new OffscreenCanvas(image.width, image.height), context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const screen = context.getImageData(0, 0, image.width, image.height).data, art = Uint8Array.from(atob(face.data), c => c.charCodeAt(0)), bad = [];
      for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) for (let k = 0; k < 3; k++) {
        const i = ((y - 2) * face.width + x) * 4, wanted = y > 1 && y < 22 && art[i + 3] ? art[i + k] : 255;
        if (Math.abs(screen[(y * image.width + x) * 4 + k] - wanted) > 2) bad.push([x, y]); // color management may round
      }
      return { size: [image.width, image.height], count: bad.length, first: bad[0] ?? null };
    }, [shot.toString('base64'), seen.canvas]);
    const scale = await page.evaluate(() => devicePixelRatio);
    if (scale === 1) expect.soft(off, 'screenshot').toEqual({ size: [width, height], count: 0, first: null });
    await page.evaluate(() => {
      window.selects.pressed = [];
      document.addEventListener('mousedown', window.selects.press = event => { event.preventDefault(); window.selects.pressed.push(event.target === window.selects.now.native); }, true);
    });
    // The outermost pixels, corners included.
    const points = [0.5, height / 2, height - 0.5].flatMap(y => [0.5, width / 2, width - 0.5].map(x => [x, y]));
    const outside = [[width + 0.5, height / 2], [width / 2, height + 0.5]];
    for (const [x, y] of [...points, ...outside]) {
      await page.mouse.move(20 + x, 20 + y); await page.mouse.down();
      expect.soft(popupIssue(await read(page), fork, 'normal', 'AAAA'), `held at ${x}, ${y}`).toBeNull();
      await page.mouse.up();
    }
    const pressed = await page.evaluate(() => { document.removeEventListener('mousedown', window.selects.press, true); return window.selects.pressed; });
    expect(pressed).toHaveLength(points.length + outside.length);
    expect([...points, ...outside].filter((_, i) => pressed[i]), 'presses that reached the select').toEqual(points);
    await expect(page.getByRole('combobox', { name: 'Choice' })).toHaveCount(1);
    await expect(page.getByRole('button')).toHaveCount(0);
  });

  check('PS7: a change of option, option text or disabled state repaints', async page => {
    const cursors = {};
    const steps = [
      ['another option', () => window.selects.choose(1), 'normal', 'AA', 'v1'],
      ['longer text', () => { window.selects.now.native.options[1].text = 'AAAAAAAAAAAA'; }, 'normal', 'AAAAAAAAAAAA', 'v1'],
      ['no text', () => { window.selects.now.native.options[1].text = ''; }, 'normal', '', 'v1'],
      ['text again', () => { window.selects.now.native.options[1].text = 'AAA'; }, 'normal', 'AAA', 'v1'],
      ['disabled', () => { window.selects.now.native.disabled = true; }, 'disabled', 'AAA', null],
      ['enabled', () => { window.selects.now.native.disabled = false; }, 'normal', 'AAA', 'v1'],
      ['disabled fieldset', () => { window.selects.now.fieldset.disabled = true; }, 'disabled', 'AAA', null],
      ['enabled fieldset', () => { window.selects.now.fieldset.disabled = false; }, 'normal', 'AAA', 'v1'],
      ['form reset', () => window.selects.now.form.reset(), 'normal', 'A', 'v0'],
    ];
    for (const [kind, resources] of [['split', split], ['one-piece', ONE_PIECE], ['push button', push]]) {
      const spec = theme(resources), fork = forkOf(resources);
      const issue = async (state, text) => { // the push button shows that these steps repaint today
        if (kind !== 'push button') return seen => popupIssue(seen, fork, state, text);
        const reference = await pushFace(page, spec, text, state === 'disabled');
        return seen => pushIssue(seen, reference);
      };
      expect((await issue('normal', 'A'))(await mount(page, { theme: spec, texts: ['A', 'AA'] })), kind).toBeNull();
      for (const [name, act, state, text, value] of steps) {
        await page.evaluate(act);
        await settles(page, await issue(state, text), `${kind}, ${name}`);
        const seen = await read(page);
        expect(seen.value, `${kind}, ${name}: form value`).toBe(value);
        (cursors[kind] ??= []).push(seen.cursor);
      }
      await remove(page);
    }
    expect(new Set(cursors['push button']).size, 'the push button has another cursor when disabled').toBe(2);
    for (const kind of ['split', 'one-piece']) expect.soft(cursors[kind], `${kind}: the cursor after each step`).toEqual(cursors['push button']);
  });

  check('PS5b: inline styles that a page sets on the wrapper survive a repaint', async page => {
    const fork = forkOf(split);
    for (const [name, value] of [['display', 'none'], ['width', '150px']]) {
      await mount(page, { theme: theme(fork), texts: ['A', 'AAA'] });
      const style = () => page.evaluate(name => window.selects.now.native.closest('.scriptoscope-select').style[name], name);
      await page.evaluate(([name, value]) => { window.selects.now.native.closest('.scriptoscope-select').style[name] = value; }, [name, value]);
      for (const [change, act, text] of [['option', () => window.selects.choose(1), 'AAA'], ['option text', () => { window.selects.now.native.options[1].text = 'AAAAAA'; }, 'AAAAAA']]) {
        await page.evaluate(act);
        const expected = expectLabel(fork, 'normal', { label: text });
        await settles(page, seen => seen.canvas ? problem(unpack(seen.canvas), expected) : 'no artwork', `${name}: another ${change} is painted`);
        expect.soft(await style(), `${name} after another ${change}`).toBe(value);
      }
      if (name === 'width') expect.soft((await read(page)).wrapper[0], 'inline width').toBe(150);
      await remove(page);
    }
    // They win over ours when the kind of face changes too, from either kind. This scheme has no disabled pop-up button.
    const both = theme([...push, ...labelled('normal')]), reference = await pushFace(page, both, 'A', true);
    for (const [name, value] of [['display', 'none'], ['width', '150px'], ['min-height', '40px']]) for (const first of [false, true]) {
      await mount(page, { theme: both, texts: ['A'], disabled: first });
      await page.evaluate(([name, value]) => window.selects.now.native.closest('.scriptoscope-select').style.setProperty(name, value), [name, value]);
      for (const disabled of [!first, first]) {
        await page.evaluate(disabled => { window.selects.now.native.disabled = disabled; }, disabled);
        const label = `${name}, ${disabled ? 'pop-up to push button' : 'push to pop-up button'}`, expected = expectLabel(fork, 'normal', { label: 'A' });
        await settles(page, seen => disabled ? pushIssue(seen, reference) : seen.canvas ? problem(unpack(seen.canvas), expected) : 'no artwork', label);
        expect.soft(await page.evaluate(name => window.selects.now.native.closest('.scriptoscope-select').style.getPropertyValue(name), name), label).toBe(value);
      }
      await remove(page);
    }
  });

  check('PS2: without pop-up artwork of its own a scheme keeps the push button face with its arrow', async page => {
    const base = theme([...push, ...split, ...ONE_PIECE]), popupBase = theme([...split, ...ONE_PIECE]);
    const enabledOnly = labelled('normal'), rows = [
      // [label, theme, disabled, whether the push button has artwork]
      ...[false, true].flatMap(disabled => [
        ['push buttons only', theme(push), disabled, true],
        ['push buttons, over a base with pop-up buttons', theme(push, { base: popupBase }), disabled, true],
        ['no buttons, over a base with both kinds', theme(nothing, { base }), disabled, true],
        ['no buttons, over a base with pop-up buttons', theme(nothing, { base: popupBase }), disabled, false],
        ['no buttons', theme(nothing), disabled, false],
      ]),
      ['no pop-up button for this state', theme([...push, ...enabledOnly]), true, true],
      ['no pop-up button for this state, no push button', theme(enabledOnly, { base: popupBase }), true, false],
    ];
    const results = [];
    for (const [label, spec, disabled, art] of rows) {
      const reference = await pushFace(page, spec, 'AA', disabled);
      expect(!!reference.canvas, `${label}: artwork of the reference`).toBe(art);
      if (!art) expect(reference.text).toBe('AA  ▾');
      results.push([`${label}, ${disabled ? 'disabled' : 'enabled'}`, pushIssue(await mount(page, { theme: spec, texts: ['AA'], disabled }), reference)]);
      await remove(page);
    }
    expectNone(results, 'push button faces');
    // One scheme can need both kinds.
    const spec = theme([...push, ...enabledOnly]), fork = forkOf(enabledOnly), reference = await freshPush(page, 'AA', true);
    expect(popupIssue(await mount(page, { theme: spec, texts: ['AA'] }), fork, 'normal', 'AA')).toBeNull();
    await page.evaluate(() => { window.selects.now.native.disabled = true; });
    await settles(page, seen => pushIssue(seen, reference), 'disabled');
    await page.evaluate(() => { window.selects.now.native.disabled = false; });
    await settles(page, seen => popupIssue(seen, fork, 'normal', 'AA'), 'enabled again');
  });

  check('PS3: pop-up artwork that cannot be drawn gives the push button face, on promotion and on every repaint', async page => {
    const single = ONE_PIECE.filter(r => r.id === IDS.normal.onePiece), text = IDS.normal.text, face = {}, results = [];
    for (const label of ['A', 'AAAA']) for (const disabled of [false, true]) face[`${label} ${disabled}`] = await freshPush(page, label, disabled);
    const plain = await freshPush(page, 'A', false, theme(nothing));
    const badArt = [
      ['record of 4 bytes', record('normal', { data: new Uint8Array(4) })],
      ['icon body of another size', [...record('normal', cinf(text, { c: 2, s: 1, mode: 5, body: 77 })), cicn(77, unique(5, 5, 9))]],
      ['two text icons with one asset', [...split, split.find(r => r.type === 'cicn' && r.id === text)]],
      ...normalArt.map(key => [`${key} does not load`, split, key]), ['one-piece button does not load', single, `cicn:${IDS.normal.onePiece}`],
    ];
    for (const [name, resources, key] of badArt) {
      const broken = key ? [key] : [], attempt = async (label, issue, extra, failing = broken) => {
        for (const guarded of [false, true]) { results.push([`${name}, ${label}${guarded ? ', guarded' : ''}`, issue(await mount(page, { theme: theme([...resources, ...extra], { broken: failing }), texts: ['A'], guarded }))]); await remove(page); }
      };
      const [direct] = await draw(page, [{ theme: theme([...resources, ...push], { broken }), options: { label: 'A' } }]);
      expect(direct?.error, `${name}: composePopupButton rejects`).toBeTruthy();
      await attempt('push button', seen => pushIssue(seen, face['A false']), push);
      await attempt('no push button', seen => pushIssue(seen, plain), []);
      await attempt('push button does not load', seen => !seen.error ? 'promoted' : seen.untouched ? null : 'the native select changed', push, [...broken, pushArt]);
    }
    expectNone(results, 'promotions');

    // The icon body fits a pop-up button of 56 pixels. A longer label needs a wider one, which cannot be drawn.
    const body = forkOf(ICON_BODY), bySize = [
      ['longer option', () => window.selects.choose(1), 'AAAA', false], ['the first option', () => window.selects.choose(0), 'A', true], ['longer text', () => { window.selects.now.native.options[0].text = 'AAAA'; }, 'AAAA', false]];
    // Only the disabled button cannot be drawn. The option changes while it shows the push button.
    const byState = [['disabled', () => { window.selects.now.native.disabled = true; }, 'A', false, true], ['another option', () => window.selects.choose(1), 'AAAA', false, true],
      ['enabled', () => { window.selects.now.native.disabled = false; }, 'AAAA', true], ['disabled fieldset', () => { window.selects.now.fieldset.disabled = true; }, 'AAAA', false, true], ['enabled fieldset', () => { window.selects.now.fieldset.disabled = false; }, 'AAAA', true]];
    for (const [name, resources, fork, steps, broken = []] of [['icon body', ICON_BODY, body, bySize], ['disabled record of 4 bytes', record('disabled', { data: new Uint8Array(4) }), forkOf(split), byState],
      ['disabled icon does not load', split, forkOf(split), byState, [`cicn:${IDS.disabled.text}`]]]) {
      expect(popupIssue(await mount(page, { theme: theme([...resources, ...push], { broken }), texts: ['A', 'AAAA'] }), fork, 'normal', 'A'), name).toBeNull();
      for (const [step, act, label, popup, disabled = false] of steps) {
        await page.evaluate(act);
        await expect.soft.poll(async () => { const seen = await read(page); return popup ? popupIssue(seen, fork, 'normal', label) : pushIssue(seen, face[`${label} ${disabled}`]); }, { message: `${name}, ${step}`, timeout: 1500 }).toBeNull();
      }
      await remove(page);
    }
  });

  check('PS3a: a label without ink gives the push button face, and no label does not need ink', async page => {
    const gray = wide([200, 180, 40]), face = await freshPush(page, 'AA'), rows = [
      // [label, artwork, whether the label has ink]
      ['text sample outside the icon', labelled('normal', { textAt: [40, 40] }), false], ['clear ink marker', markers('normal', { ink: false }), false],
      ['ink in the color of its background', labelled('normal', { text: gray }), true], ['clear shadow marker', markers('normal', { shadow: false }), true],
    ], results = [];
    for (const [name, resources, ink] of rows) {
      const fork = forkOf(resources), spec = theme([...resources, ...push]);
      const issue = (seen, label) => label && !ink ? pushIssue(seen, face) : popupIssue(seen, fork, 'normal', label);
      const [direct] = await draw(page, [{ theme: spec, options: { label: 'AA' } }]);
      expect(direct && problem(direct, expectLabel(fork, 'normal', { label: 'AA' })), `${name}: composePopupButton still draws it`).toBeNull();
      results.push([`${name}, first`, issue(await mount(page, { theme: spec, texts: ['', 'AA'], selected: 1 }), 'AA')]);
      await remove(page);
      results.push([`${name}, no label first`, issue(await mount(page, { theme: spec, texts: ['', 'AA'] }), '')]);
      for (const [i, label] of [[1, 'AA'], [0, '']]) {
        await page.evaluate(i => window.selects.choose(i), i);
        await expect.soft.poll(async () => issue(await read(page), label), { message: `${name}, repaint with "${label}"`, timeout: 1500 }).toBeNull();
      }
      await remove(page);
    }
    expectNone(results, 'promotions');
  });

  check('PS7: a new theme changes the kind of face and the height of the wrapper', async page => {
    const kinds = { split, push, 'one-piece': ONE_PIECE, plain: nothing }, fresh = {};
    for (const kind of ['push', 'plain']) fresh[kind] = await freshPush(page, 'AA', false, theme(kinds[kind]));
    const issue = (seen, kind, text) => fresh[kind] ? pushIssue(seen, fresh[kind])
      : popupIssue(seen, forkOf(kinds[kind]), 'normal', text);
    expect(fresh.plain.wrapper[1], 'the two kinds differ in height').not.toBe(24);
    expect(issue(await mount(page, { theme: theme(push), texts: ['A', 'AA'], selected: 1 }), 'push', 'AA')).toBeNull();
    for (const kind of ['split', 'push', 'one-piece', 'plain', 'split', 'one-piece']) {
      const seen = await page.evaluate(async spec => { const { selects, popup } = window; await selects.promote(await popup.open(spec)); return selects.read(); }, theme(kinds[kind]));
      expect(issue(seen, kind, 'AA'), `changed to ${kind}`).toBeNull();
    }
    await page.evaluate(() => window.selects.choose(0));
    await settles(page, seen => issue(seen, 'one-piece', 'A'), 'the last theme paints the next change');
    const restored = await page.evaluate(() => { const { selects } = window; selects.restore(); selects.restore(); const { native, parent, form } = selects.now;
      return { parent: native.parentNode === parent, alone: parent.children.length === 1, style: native.getAttribute('style'), value: new FormData(form).get('choice') }; });
    expect(restored).toEqual({ parent: true, alone: true, style: 'width: 123px; color: green', value: 'v0' });
  });

  check('PS7: only the newest of several quick changes shows, however late the artwork arrives', async page => {
    const fork = forkOf(split), slow = () => ({ theme: theme(split, { held: normalArt }), fresh: true, texts: ['A', 'AA', 'AAA', 'AAAAA'], disabled: true });
    const held = async (act, arg) => { const request = page.waitForRequest('**/popup-held?*', { timeout: 3000 }); request.catch(() => {}); await page.evaluate(act, arg); await request; };
    /** Release the artwork and list every face that shows from then on. */
    const release = () => page.evaluate(async () => {
      const { selects } = window, shown = [];
      const look = () => { const { canvas } = selects.read(); if (shown.at(-1)?.data !== canvas?.data) shown.push(canvas); };
      const observer = new MutationObserver(look);
      observer.observe(selects.now.holder, { subtree: true, childList: true, attributes: true });
      look(); await window.releaseHeldImages();
      for (const end = performance.now() + 400; performance.now() < end;) { await new Promise(requestAnimationFrame); look(); }
      observer.disconnect();
      return shown;
    });
    // Requests for one state: the last option wins, and those before it never show.
    expect(popupIssue(await mount(page, slow()), fork, 'disabled', 'A')).toBeNull();
    await held(() => { window.selects.now.native.disabled = false; });
    await page.evaluate(async () => { for (const i of [3, 1, 2]) { window.selects.choose(i); await new Promise(requestAnimationFrame); } });
    const pending = await read(page), shown = await release();
    await settles(page, seen => popupIssue(seen, fork, 'normal', 'AAA'), 'the last option');
    const allowed = [pending.canvas.data, (await read(page)).canvas.data];
    expect(shown.filter(canvas => !allowed.includes(canvas?.data)).map(canvas => canvas && [canvas.width, canvas.height]), 'faces of older requests').toEqual([]);
    await remove(page);
    // The newest request finishes first. The older one must not replace it.
    expect(popupIssue(await mount(page, slow()), fork, 'disabled', 'A')).toBeNull();
    await held(() => { window.selects.now.native.disabled = false; window.selects.choose(3); });
    await page.evaluate(() => { window.selects.now.native.disabled = true; window.selects.choose(1); });
    await settles(page, seen => popupIssue(seen, fork, 'disabled', 'AA'), 'the newest request, while older artwork loads');
    expect(await release(), 'faces after the older artwork arrives').toHaveLength(1);
    expect(popupIssue(await read(page), fork, 'disabled', 'AA')).toBeNull();
    await remove(page);
    // The select changes while its first face loads.
    for (const [label, act, state] of [['option', () => window.selects.choose(2), 'normal'], ['option and state', () => { window.selects.choose(2); window.selects.now.native.disabled = true; }, 'disabled']]) {
      await held(spec => { window.selects.first = window.selects.mount(spec); }, { ...slow(), disabled: false });
      await page.evaluate(act);
      await page.evaluate(async () => { window.releaseHeldImages(); await window.selects.first; });
      await settles(page, seen => popupIssue(seen, fork, state, 'AAA'), `${label} changed during the first paint`);
      await remove(page);
    }
  });

  check('PS3 PS7: abort, restore and disposal stop a pending face, and no other face takes its place', async page => {
    // The push button row shows what happens today.
    for (const [kind, resources, art] of [['pop-up and push button', [...split, ...push], normalArt], ['pop-up button', split, normalArt], ['push button', push, [pushArt]]]) {
      const slow = { theme: theme(resources, { held: art }), fresh: true, texts: ['A', 'AA'], guarded: true };
      const request = page.waitForRequest('**/popup-held?*', { timeout: 3000 });
      const first = page.evaluate(spec => window.selects.mount(spec), slow);
      await request;
      const aborted = await page.evaluate(() => { const { now, read } = window.selects; now.life.abort(); const early = read(); window.releaseHeldImages(); return early; });
      expect(aborted, `${kind}: the native select stays while the first face loads`).toEqual({ wrapper: null, untouched: true });
      expect(await first, `${kind}: aborted before the first face`).toEqual({ wrapper: null, untouched: true });
      await remove(page);

      expect((await mount(page, { ...slow, disabled: true })).faces).toBe(1);
      const repaint = page.waitForRequest('**/popup-held?*', { timeout: 3000 });
      await page.evaluate(() => { window.selects.now.native.disabled = false; window.selects.choose(1); });
      await repaint;
      const result = await page.evaluate(async () => {
        const { selects } = window, { native, parent, life, form } = selects.now, wrapper = native.closest('.scriptoscope-select');
        life.abort(); selects.restore();
        const before = wrapper.outerHTML, own = native.outerHTML;
        await window.releaseHeldImages(); await new Promise(resolve => setTimeout(resolve, 200));
        return { back: native.parentNode === parent && parent.children.length === 1, wrapper: wrapper.isConnected, painted: wrapper.outerHTML !== before, changed: native.outerHTML !== own,
          style: native.getAttribute('style'), value: new FormData(form).get('choice') };
      });
      expect(result, `${kind}: restored during a repaint`).toEqual({ back: true, wrapper: false, painted: false, changed: false, style: 'width: 123px; color: green', value: 'v1' });
      await remove(page);

      const gone = { wrapper: null, untouched: true, error: 'AbortError' };
      expect.soft(await mount(page, { ...slow, disposed: true }), `${kind}: disposed before the promotion`).toEqual(gone);
      await remove(page);
      const load = page.waitForRequest('**/popup-held?*', { timeout: 3000 });
      await page.evaluate(spec => { window.selects.first = window.selects.mount(spec); }, slow);
      await load;
      expect.soft(await page.evaluate(() => { window.selects.now.theme.dispose(); window.releaseHeldImages(); return window.selects.first; }), `${kind}: disposed while the first face loads`).toEqual(gone);
      await remove(page);
      const before = await mount(page, { ...slow, disabled: true });
      await page.evaluate(async () => { const { now, choose } = window.selects; now.theme.dispose(); now.native.disabled = false; choose(1); await new Promise(resolve => setTimeout(resolve, 200)); });
      // Today a push button repaint of a disposed theme leaves its AbortError unhandled. No other error may.
      const { canvas, faces, wrapper } = await read(page), errors = await page.evaluate(() => window.selects.unhandled.splice(0));
      expect.soft(errors.filter(error => !error.startsWith('AbortError')), `${kind}: unhandled rejections`).toEqual([]);
      expect.soft({ faces, wrapper, same: canvas?.data === before.canvas.data }, `${kind}: disposed before a repaint`).toEqual({ faces: 1, wrapper: before.wrapper, same: true });
      await remove(page);
    }
  });
}
