// Colour-table value lookup (docs/spec/engine/procedural-frame.md §3.5 CT1–CT3).
// Extracted from proceduralFrame.ts so dialogContent.ts can resolve actb/dctb
// entry 0 without pulling the procedural-frame driver and art tables into the
// eager runtime bundle.
import { PF_COLOR_LOOKUP, type PfColorTableEntry } from '../tables/dialogContent.js';

/** A colour table resource (`actb`, `dctb`, `clut`) as the adapter supplies it: entries in position order. */
export interface PfColorTable {
  readonly entries: readonly PfColorTableEntry[];
}

/** §3.5 CT1–CT3: "entry n" of a colour table, found by value. Null when the position does not exist. */
export function colorTableEntry(t: PfColorTable, n: number): { entry: PfColorTableEntry | null; row: string } {
  const L = PF_COLOR_LOOKUP, e = t.entries, last = e.length - 1;
  if (n <= last && e[n]?.value === n) return { entry: e[n]!, row: L.byPosition.id };
  if (last >= 0 && e[last]!.value === 0) return { entry: e[n] ?? null, row: L.lastZero.id };
  for (let i = last; i >= 0; i--) if (e[i]!.value === n) return { entry: e[i]!, row: L.search.id };
  return { entry: e[0] ?? null, row: L.search.id };
}
