// Scheme authoring toolkit: the write-side counterpart of tools/theme-loader/.
// Pure and portable (no fs, no DOM). Start with docs/authoring-a-scheme.md.
export { writeResourceFork, SCHEME_ATTRIBUTES } from './resource-fork-writer.js';
export { encodeCicn } from './encode-cicn.js';
export { encodeWnd, encodeCinf, encodeColr, encodeVers } from './encode-records.js';
export { Raster, mix, verticalGradient, ditheredGradient, bayer } from './raster.js';
export { parseColor, srgbToStored } from './color.js';
export { windowLayout } from './window-layout.js';
export { checkScheme, titleContrast } from './check-scheme.js';
export { writeMacBinary, schemeFileName } from './macbinary.js';
export { encodePpat } from './encode-ppat.js';
export { encodeIconPlane, encodeIconList, encodeIconFamily, SYSTEM_PALETTE_16, SYSTEM_PALETTE_256 } from './encode-icons.js';
export { encodeClut, encodeHeaderClut } from './encode-clut.js';
export { frameLayout, stripLayout, pressedStripFrom } from './frame-layout.js';
export { fitPalette, colorCount } from './fit-palette.js';
export { simulate8bit, systemEntryFor, nearestSystemIndex } from './sim8.js';
export { paletteReport, formatPaletteReport, flattenPalette, contrastRatio, relativeLuminance, CONTRAST_FLOORS } from './palette-report.js';
export { contactSheet } from './contact-sheet.js';
export { encodeStrList, toMacRoman, pascalString } from './encode-strings.js';
export { encodeDlog, encodeDitl, DIALOG_POSITION, DITL_TYPE } from './encode-dialog.js';
export { encodeCrsr, encodeCrsrRecord } from './encode-crsr.js';
export { encodeSnd, synthesize, toOffsetBinary, SND_RATE } from './encode-snd.js';
export { aboutBox, arrowCursors, shadeSounds, rasterFromIconFamily, ARROW, ABOUT_ID, ABOUT_ICON_ID } from './classic-extras.js';
export { assembleScheme, resourceCollector } from './assemble-scheme.js';
export { transpose, flipY, rolled, hiddenPixel, openFace, sampleFace, barRaster, sdTriangle } from './raster-ops.js';
export { roundRectMask, discMask, paintBevel, bevelButtonFace, popupPlate, popupArrows } from './pixel-shapes.js';
export {
  addPushButtons, addCheckables, scrollTracks, addScrollbars, addSliders, SLIDER_THUMB, addTabs, TAB_SIZES,
  addBevelButtons, BEVEL_SIZES, addPopupButtons, addMenus, MENU_BAR_HEIGHT, addProgress, addListHeaders,
  addDisclosures, addGrowBoxes, addFinderColours,
} from './control-families.js';
export { addFinderIcons, FINDER_FOLDERS, TRASH_EMPTY, TRASH_FULL, EMBLEMS } from './finder-icons.js';
