// Resource identities and sample points of docs/spec/engine/menu-appearance.md
// ("Resources" and "Older palettes"). The runtime reads them in src/menuAppearance.ts.

type Point = readonly [x: number, y: number];

export interface MenuPalette {
  readonly id: number;
  readonly width: number;
  readonly height: number;
  readonly fill: Point;
  readonly ink: Point;
  readonly shadow: Point;
}

export const MENU_FACE_IDS = { bar: -12240, title: -12239, selectedTitle: -12238, dropdown: -12237, selectedItem: -12236 } as const;
export const MENU_DIVIDER_ID = -12235;

const SMALL_PALETTE = { width: 8, height: 4, fill: [1, 0], ink: [2, 1], shadow: [6, 3] } as const;
export const MENU_PALETTES = {
  bar: { id: -12288, width: 20, height: 8, fill: [8, 1], ink: [8, 2], shadow: [8, 3] },
  selected: { id: -12287, ...SMALL_PALETTE },
  dropdown: { id: -12272, ...SMALL_PALETTE },
} as const satisfies Record<string, MenuPalette>;

/** Upper then lower divider colors, in the bar palette. */
export const MENU_PALETTE_DIVIDER_ROWS = [[8, 4], [8, 5]] as const satisfies readonly Point[];

/** Order of the resource table, which is the order issues are reported in (L2). */
export const MENU_RESOURCE_ORDER: readonly number[] = [
  ...Object.values(MENU_FACE_IDS), MENU_DIVIDER_ID, ...Object.values(MENU_PALETTES).map(p => p.id),
];
