# Pop-up menu button

This contract draws the closed button that opens a pop-up menu. The menu itself,
its items and all input stay with the host. Rows marked *measured* come from
Find File in System 7.5.5 with Kaleidoscope 2.3.1, using all 18 shipped schemes and the
Reference scheme. Rows marked *policy* are choices for this API. No listing was
used, so the rows carry no addresses.

## Public surface

Export the function and its options type from the renderer entry, so the main
entry carries them too. Mark both experimental.

```ts
composePopupButton(theme: ThemeInput, options?: PopupButtonOptions): Promise<PixelBuffer | null>

interface PopupButtonOptions {
  label?: string;
  pressed?: boolean;
  disabled?: boolean;     // wins over pressed
  minWidth?: number;      // default 56
  height?: number;        // default 20
  fontSize?: number;      // default 12, finite and at least 6
}
```

The result is exactly the control, `W × H` source pixels, with transparency where
the artwork has it. `null` means that the scheme has no usable artwork for the
requested state. Coordinates below start at 0 in the top left corner of the control.

## Resources

Match color icons by their signed source ID in the theme's own manifest, never by name.
Use the first element with an ID. Never consult a base theme. A load creates no element
for an icon it can't decode, so that icon counts as absent, as it does for menus.

| Color icon | Disabled | Normal | Pressed |
| --- | --- | --- | --- |
| text section | −8208 | −8207 | −8206 |
| arrow section | −8205 | −8204 | −8203 |
| arrow glyph | −8199 | −8198 | −8197 |
| one-piece button | −8224 | −8223 | −8222 |

| # | Condition | Result | Basis |
| --- | --- | --- | --- |
| R1 | The text section exists and has the geometry record with its own ID | Draw the split button. Ignore the one-piece button. | measured |
| R2 | Otherwise, the one-piece button exists and is 30 × 15 | Draw the one-piece button. | measured |
| R3 | Otherwise | `null`. Never substitute another state's artwork. | policy |
| R4 | In a split button the arrow section is absent, or lacks its own geometry record | The text section covers the whole control. The glyph and the label keep their places. | absent: measured. No record: policy |
| R5 | In a split button the glyph is absent | Draw no glyph. | measured |

Each face needs exact raw color samples and the same prepared inputs as a push
button face. Register the text and arrow sections with the engine's loader needs in
the same way. Ordinary loads must work with no new option. A load that leaves out the
geometry records counts as having none.

## Size

| # | Rule | Basis |
| --- | --- | --- |
| S1 | `H` is `height` rounded to the nearest whole pixel, halves up, and never less than 15. | policy |
| S2 | `W` is the largest of 56, `minWidth` rounded the same way, and the label width, rounded up, plus 34. The label takes 6 before it, 6 after it and 22 for the arrow. Without a label its width is 0. A label counts even when the theme has no color to draw it in. | policy |
| S3 | A `minWidth`, `height` or `fontSize` that is not finite, or a `fontSize` under 6, rejects with a `RangeError`. | policy |

## Split button

Both sections are ordinary control faces: a body fill or pattern, then the border.
Paint them with the shared painter in [qd-primitives.md](qd-primitives.md), as a push
button face does, including raw samples, tiled bands and pattern phase. Pattern
coordinates have their origin at the control's top left corner.

| # | In this order | Rectangle, half-open | Basis |
| --- | --- | --- | --- |
| P1 | arrow section | x from `W − 22` to `W`, full height | measured |
| P2 | text section | x from 0 to `W − 21`, full height. It covers the first column of the arrow section. | measured |
| P3 | glyph | Its own size, with its left edge at `W − 22 + floor((22 − glyph width) / 2)` and top at `floor((H − glyph height) / 2)`. Keep earlier pixels where it is transparent, and clip to the control. | measured |
| P4 | label | See below. | measured |

The arrow section is 22 wide whatever the glyph's width. Glyph widths from 9 to 13
were measured. Label ink and emboss are the text section's own text and emboss
samples, under the push button's rules. The arrow section's samples color nothing.

## One-piece button

The icon holds a whole small button: a frame, a divider and an arrow. Stretch the frame
to the control, then place the arrow. Copy pixels with their transparency.

| # | Destination columns | Source column | Basis |
| --- | --- | --- | --- |
| Q1 | 0 to 3 | the same | measured |
| Q2 | 4 to `W − 23` | 3 | measured |
| Q3 | `W − 22` to `W − 20`, the divider | 8 to 10, in order | measured |
| Q4 | `W − 19` to `W − 5` | 11 | measured |
| Q5 | `W − 4` to `W − 1` | 26 to 29, in order | measured |

| # | Destination rows | Source row | Basis |
| --- | --- | --- | --- |
| Q6 | 0 to 3 | the same | measured |
| Q7 | 4 to `H − 5` | 4 | measured |
| Q8 | `H − 4` to `H − 1` | 11 to 14, in order | measured |

| # | Then the arrow | Basis |
| --- | --- | --- |
| Q9 | Copy source columns 14 to 23 of rows 5 to 10 as one 10 × 6 block. Its left edge is `W − 16` and its top edge is `5 + floor((H − 15) / 2)`. It replaces the pixels there, including with transparent ones. | measured. Replacement: policy |

Nothing else in the icon is drawn. Two pixels outside those parts give the label
colors: ink at (7, 7) and shadow at (6, 7). One that is not fully opaque is missing.
Without ink there is no label. Without a shadow color there is no shadow.

## Label

| # | Rule | Basis |
| --- | --- | --- |
| L1 | One line. A line break counts as one space, and so does a carriage return with its line feed. The pen starts at x = 6, in both kinds of button. | measured |
| L2 | The baseline is `floor((H − (ascent + descent)) / 2) + ascent`. | measured at 12 px |
| L3 | Draw the shadow or emboss first, one pixel right and down, then the ink. | measured |
| L4 | Clip both to x from 6 to `W − 22` and to the control's height. | policy |
| L5 | Use the push button's font family, browser metrics and glyph drawing. | policy |

## Failures and lifetime

| # | Requirement |
| --- | --- |
| F1 | When an element exists but its image or pattern fails to load or decode, the call rejects. It is never reported as `null`. |
| F2 | Unsupported or malformed face metadata rejects, as it does for push buttons. So does a face whose color samples cannot be prepared because two icons share one asset. A face that paints without a text sample has no label. |
| F3 | A disposed theme, or one disposed before the result settles, rejects with an `AbortError`. |
| F4 | Read the options and capture every asset before the first asynchronous step. |
| F5 | The buffer belongs to the caller. Changing it affects neither the theme nor a later call. |
| F6 | Owned and URL-backed themes give the same pixels. |

## Promoted select

`promoteControl` and `promoteGuardedControl` paint a passive face behind a native
`<select>`. Kaleidoscope never drew a closed pop-up menu as a push button, so the
face is this pop-up button wherever the scheme has one.

| # | Rule | Basis |
| --- | --- | --- |
| PS1 | The face is `composePopupButton(theme, { label, disabled })` with every other option left out. `label` is the text of the selected option, read as before, with no added “▾”. `disabled` is the select's effective state, including a disabled fieldset. | drawing: measured. Use for a `<select>`: policy |
| PS2 | When that is `null`, keep today's push button face with its “▾”, and the baseline button behind that. Nothing about that path changes, its base theme included. PF5 in [push-button.md](push-button.md) applies to a `<select>` only here. | policy |
| PS3 | When it rejects because the request was aborted or the theme disposed, behave as today for a push button face. When it rejects for any other reason, treat that state as having no pop-up button and use the PS2 path. This holds for the promotion and for every repaint, so the face never keeps an option or state the select has left because of pop-up art. If the PS2 path rejects too, the promotion or repaint fails as it does today. | policy |
| PS3a | A label that has text but no ink, because its text sample or an emboss sample that the push button rules need is missing or not fully opaque, also counts as having no pop-up button. An empty label does not need ink. `composePopupButton` itself still returns such a face without its label. Ink that has the same color as its background is still ink. | policy |
| PS4 | One source pixel is one CSS pixel, drawn with hard pixel edges like the button face. | policy |
| PS5 | The wrapper is at least 24 CSS pixels tall for this face. The artwork keeps its own size, centered vertically with any odd pixel below it. The native select covers the whole wrapper, so the target for a finger is taller than the artwork. | policy |
| PS5a | The wrapper takes its width from its contents (`fit-content`), not from a fixed number of pixels. Alone, it is exactly as wide as the artwork, also where a grid or column layout would stretch it. Page CSS keeps its usual say: `canvas { max-width: 100% }` still shrinks a long face with its wrapper, and padding on the wrapper adds to it under either `box-sizing`, so the artwork stays inside the area the select covers. A `width` in a page stylesheet has no effect. `min-width` and an inline `width` do. | policy |
| PS5b | Set the wrapper's layout styles when the kind of face changes, never on a repaint of the same kind. A page that hides or sizes the wrapper with inline styles keeps that. | policy |
| PS6 | Everything else about the promotion stays: the native select owns focus, keys, name, form value and list. The face is one hidden, inert, unfocusable child of the wrapper with the class `scriptoscope-button` and the `aria-label` it has today, “▾” included. | policy |
| PS7 | A change of option, option text or disabled state repaints, and only the newest request may show. A new theme can change the kind of face in either direction, and the wrapper's height with it. Disposal and abort behave as they do today. | policy |
| PS8 | Draw no pressed state, as today. The browser owns the open list and doesn't report reliably when it closes. | policy |

## Not covered

- **Unmeasured:** heights other than 20, and widths other than 140, 144 and 224.
  They follow the same rules by policy.
- **Unused artwork:** the arrow-only buttons (−8202 to −8200, −8216 to −8214), the
  small arrow glyphs (−8196 to −8194) and −8193 to −8191. We have not seen
  when Kaleidoscope draws them.
- **Elsewhere:** native type, keyboard focus and opening the menu. The procedural
  `platinumPopupMenu` does not change.
