// MountHandle.openModal — themed-modal helper. Owns the visibility toggle,
// backdrop click, Esc key, focus trap, focus restore, and bubbled
// scriptoscope:close listener. The consumer keeps their wrap markup +
// CSS (the wrap's `position: fixed` shell + backdrop styling); the
// helper just flips `data-scriptoscope-modal-open` on it and handles
// the rest.
//
// The shape was chosen to replace ~70 LoC of consumer modal wiring
// (visibility class toggle, backdrop click, Esc, MutationObserver for
// close-widget) with one library call — architect-reviewer #5
// (2026-05-31). The focus trap (Tab/Shift+Tab cycle, focus restore on
// close) closes a real a11y gap the demo's hand-rolled modal had.

import { OwnedMutations } from './restoration.js';

/** Focusable elements per WAI-ARIA inert/focus management guidance. */
// Each entry excludes [aria-hidden="true"] — promoted form controls
// (control.ts) mark the native input aria-hidden + tabIndex=-1 to leave
// the skinned face as the sole AT target. Without this exclusion the
// `input:not([disabled])` selector still matches them, so a modal's
// initial-focus or trap-redirect could land on the AT-invisible native
// input. (Third-pass a11y reviewer 2026-05-31.)
const FOCUSABLE_SEL = [
  'a[href]:not([aria-hidden="true"])',
  'button:not([disabled]):not([aria-hidden="true"])',
  'input:not([disabled]):not([type="hidden"]):not([aria-hidden="true"])',
  'select:not([disabled]):not([aria-hidden="true"])',
  'textarea:not([disabled]):not([aria-hidden="true"])',
  '[tabindex]:not([tabindex="-1"]):not([aria-hidden="true"])',
].join(',');

function parentAcrossShadow(node: Element): Element | null {
  if (node.assignedSlot) return node.assignedSlot;
  if (node.parentElement) return node.parentElement;
  const root = node.getRootNode?.() as (Node & { host?: Element }) | undefined;
  return root?.host ?? null;
}

function isFocusableVisible(el: HTMLElement, stop: Element): boolean {
  for (let cur: Element | null = el; cur; cur = parentAcrossShadow(cur)) {
    if (cur.hasAttribute?.('inert') || (cur as HTMLElement).hidden) return false;
    const cs = getComputedStyle(cur);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (cur === stop) break;
  }
  return true;
}

/** Walk flat-tree descendants of `root`, projecting `<slot>` assignments so
 *  light-DOM content and shadow chrome controls appear in browser Tab order. */
function findFocusable(root: Element): HTMLElement[] {
  const out: HTMLElement[] = [];
  const visit = (el: Element) => {
    if (typeof HTMLSlotElement !== 'undefined' && el instanceof HTMLSlotElement) {
      const assigned = el.assignedElements({ flatten: false });
      for (const child of (assigned.length > 0 ? assigned : Array.from(el.children))) visit(child);
      return;
    }
    if (el instanceof HTMLElement && el.matches(FOCUSABLE_SEL)) out.push(el);
    if (el.shadowRoot) walk(el.shadowRoot);
    else walk(el);
  };
  const walk = (n: ParentNode) => {
    for (const child of Array.from(n.children)) visit(child);
  };
  walk(root);
  const visible = out.filter((el) => isFocusableVisible(el, root));
  // Sort by tab-order (positive tabindex first, then flat-tree order).
  return visible
    .map((el, index) => ({ el, index, tab: el.tabIndex > 0 ? el.tabIndex : 0 }))
    .sort((a, b) => (a.tab > 0 && b.tab > 0 ? a.tab - b.tab : a.tab > 0 ? -1 : b.tab > 0 ? 1 : 0) || a.index - b.index)
    .map(({ el }) => el);
}

/** Window hosts inside the wrap re-derive their modal hit exemption (hit-regions HP42). */
function notifyHosts(wrap: HTMLElement): void {
  for (const host of Array.from(wrap.querySelectorAll('[data-scriptoscope-window-host]'))) {
    host.dispatchEvent(new Event('scriptoscope:modalchange'));
  }
}

export interface OpenModalOptions {
  /** Fires after close has completed (after focus restore). */
  onClose?: (() => void) | undefined;
  /** Element to focus when the modal closes. Default: the document's
   *  activeElement at open-time (typically the trigger button). Pass null
   *  to skip focus restore entirely. */
  returnFocusTo?: HTMLElement | null;
}

export interface OpenModalHandle {
  /** Programmatic close (same path as Esc / backdrop / chrome-close). */
  close(): void;
}

const modalStack: { wrap: HTMLElement; close: () => void }[] = [];
const runtimeInerted = new Set<HTMLElement>();

function syncModalInert(): void {
  const top = modalStack[modalStack.length - 1];
  const needed = new Set<HTMLElement>();
  if (top) {
    let cursor: Node | null = top.wrap;
    while (cursor && cursor !== document.body && cursor !== document.documentElement) {
      const parent: Node | null = cursor.parentNode;
      if (!parent) break;
      if ('children' in parent) {
        for (const sibling of Array.from((parent as ParentNode).children)) {
          if (sibling === cursor || !(sibling instanceof HTMLElement)) continue;
          if (sibling.hasAttribute('inert') && !runtimeInerted.has(sibling)) continue;
          needed.add(sibling);
        }
      }
      cursor = parent.nodeType === 11 && 'host' in parent ? (parent as ShadowRoot).host : parent;
    }
  }
  for (const el of [...runtimeInerted]) {
    if (!needed.has(el)) {
      el.removeAttribute('inert');
      runtimeInerted.delete(el);
    }
  }
  for (const el of needed) {
    if (!runtimeInerted.has(el)) {
      el.setAttribute('inert', '');
      runtimeInerted.add(el);
    }
  }
}

/** Open `wrap` as a themed modal. The wrap is expected to already contain a
 *  `[data-scriptoscope-window]` article that the runtime has promoted; this
 *  helper does NOT do the promotion. Returns `{ close }` for programmatic
 *  control. Idempotent: calling openModal twice on the same wrap before close
 *  is a no-op (returns the same handle). */
export function openModal(wrap: HTMLElement, options: OpenModalOptions = {}): OpenModalHandle {
  // Idempotent: if already open, return a handle pointing at the existing close.
  const existing = (wrap as unknown as { __scriptoscopeModalClose?: () => void }).__scriptoscopeModalClose;
  if (existing) return { close: existing };

  const returnFocusTo = options.returnFocusTo === undefined
    ? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    : options.returnFocusTo;

  const wrapMutations = new OwnedMutations();
  let closed = false;
  let lastShiftTab = false;
  // Default true so synthetic `wrap.click()` without a preceding pointerdown still closes;
  // set false when a real pointerdown begins inside a child so selection-drag release onto
  // the backdrop does not dismiss the modal.
  let pointerDownOnBackdrop = true;

  // Flip the attribute → consumer CSS makes the wrap visible. Single
  // toggle the consumer wires their fade/scale transition off.
  wrap.setAttribute('data-scriptoscope-modal-open', '');
  notifyHosts(wrap);
  // Polite + role for screen readers (the consumer markup doesn't need
  // role=dialog because the themed window inside ALREADY has it — the
  // wrap is just the backdrop chrome).
  if (!wrap.hasAttribute('role')) wrapMutations.attribute(wrap, 'role', 'presentation');

  const isTopModal = (): boolean => modalStack[modalStack.length - 1]?.close === close;

  // Initial focus: first focusable inside the wrap, or fallback to wrap itself
  // (with tabindex=-1) so Esc still works. Defer one microtask so promoted
  // shadow content is queryable.
  queueMicrotask(() => {
    if (closed || !isTopModal()) return;
    const focusables = findFocusable(wrap);
    if (focusables.length > 0) {
      focusables[0]?.focus();
    } else {
      if (!wrap.hasAttribute('tabindex')) wrapMutations.attribute(wrap, 'tabindex', '-1');
      wrap.focus();
    }
  });

  const onPointerDown = (e: PointerEvent) => {
    pointerDownOnBackdrop = e.target === wrap;
  };

  const onBackdropClick = (e: MouseEvent) => {
    const startedOnBackdrop = pointerDownOnBackdrop;
    pointerDownOnBackdrop = true;
    // Only close when both press and release targeted the wrap itself (not a descendant).
    if (e.target === wrap && startedOnBackdrop) close();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!isTopModal()) return;
    if (e.key === 'Tab') {
      lastShiftTab = e.shiftKey;
      const focusables = findFocusable(wrap);
      if (focusables.length === 0) {
        e.preventDefault();
        if (!wrap.hasAttribute('tabindex')) wrapMutations.attribute(wrap, 'tabindex', '-1');
        wrap.focus();
        return;
      }
      let active: Element | null = document.activeElement;
      while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
      if (!e.shiftKey && active === focusables[focusables.length - 1]) {
        e.preventDefault();
        focusables[0]!.focus();
      } else if (e.shiftKey && (active === focusables[0] || active === wrap)) {
        e.preventDefault();
        focusables[focusables.length - 1]!.focus();
      }
      return;
    }
    lastShiftTab = false;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  // Focus trap via `focusin` redirect across light and shadow roots.
  let redirecting = false;
  const onFocusIn = (e: FocusEvent) => {
    if (redirecting || !isTopModal()) return;
    if (typeof e.composedPath === 'function' ? e.composedPath().includes(wrap) : wrap.contains(e.target as Node | null)) return;
    // Focus escaped the wrap — pull it back (last focusable on Shift+Tab, else first).
    const focusables = findFocusable(wrap);
    const back = (lastShiftTab ? focusables[focusables.length - 1] : focusables[0])
      ?? (wrap.hasAttribute('tabindex') ? wrap : null);
    lastShiftTab = false;
    if (back) {
      redirecting = true;
      back.focus();
      queueMicrotask(() => { redirecting = false; });
    }
  };

  const onInnerClose = () => close();
  const rootNode = wrap.getRootNode?.() ?? document;

  const close = () => {
    if (closed) return;
    closed = true;
    const idx = modalStack.findIndex(entry => entry.close === close);
    if (idx >= 0) modalStack.splice(idx, 1);
    wrap.removeAttribute('data-scriptoscope-modal-open');
    wrapMutations.restore();
    notifyHosts(wrap);
    wrap.removeEventListener('pointerdown', onPointerDown);
    wrap.removeEventListener('click', onBackdropClick);
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('focusin', onFocusIn);
    if (rootNode !== document) rootNode.removeEventListener('focusin', onFocusIn as EventListener);
    wrap.removeEventListener('scriptoscope:close', onInnerClose);
    syncModalInert();
    delete (wrap as unknown as { __scriptoscopeModalClose?: () => void }).__scriptoscopeModalClose;
    if (returnFocusTo && typeof returnFocusTo.focus === 'function') {
      try { returnFocusTo.focus(); } catch { /* swallow */ }
    }
    options.onClose?.();
  };

  modalStack.push({ wrap, close });
  syncModalInert();
  wrap.addEventListener('pointerdown', onPointerDown);
  wrap.addEventListener('click', onBackdropClick);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('focusin', onFocusIn);
  if (rootNode !== document) rootNode.addEventListener('focusin', onFocusIn as EventListener);
  wrap.addEventListener('scriptoscope:close', onInnerClose);
  (wrap as unknown as { __scriptoscopeModalClose?: () => void }).__scriptoscopeModalClose = close;

  return { close };
}
