// docs/spec/engine/popup-button.md: resource identities and measurements.
export const POPUP_BUTTON_IDS = {
  disabled: { text: -8208, arrow: -8205, glyph: -8199, onePiece: -8224 },
  normal: { text: -8207, arrow: -8204, glyph: -8198, onePiece: -8223 },
  pressed: { text: -8206, arrow: -8203, glyph: -8197, onePiece: -8222 },
} as const;
export type PopupButtonState = keyof typeof POPUP_BUTTON_IDS;

/** The two sections painted as control faces. */
export const POPUP_SECTION_IDS = { bases: Object.values(POPUP_BUTTON_IDS).flatMap(ids => [ids.text, ids.arrow]), terms: [] } as const;

/** S1 to S3, P1 to P3, L1 and L4. `overlap` is the arrow section column under the text section. */
export const POPUP_BUTTON = { arrowWidth: 22, overlap: 1, labelInset: 6, shadowOffset: 1,
  minWidth: 56, height: 20, minHeight: 15, fontSize: 12, minFontSize: 6 } as const;

/** R2 and Q1 to Q9. The frame has square corners. One column on each side of the divider, and one row, stretch. */
export const POPUP_ONE_PIECE = { width: 30, height: 15, corner: 4, dividerWidth: 3,
  stretch: { left: 3, right: 11, row: 4 }, arrow: { x: 14, y: 5, width: 10, height: 6 },
  ink: { x: 7, y: 7 }, shadow: { x: 6, y: 7 } } as const;
