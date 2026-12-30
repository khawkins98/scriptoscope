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
Use the first element with an ID. Never consult a base theme, as for sliders and
checkboxes.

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
| R4 | In a split button the arrow section is absent, or lacks its own geometry record | The text section covers the whole control. | absent: measured. No record: policy |
| R5 | In a split button the glyph is absent | Draw no glyph. | measured |

Each face needs exact raw color samples and the same prepared inputs as a push
button face. Register the text and arrow sections with the engine's loader needs in
the same way. Ordinary loads must work with no new option.

## Size

| # | Rule | Basis |
| --- | --- | --- |
| S1 | `H` is `height` rounded, and never less than 15. | policy |
| S2 | `W` is the largest of 56, `minWidth` rounded, and the label width plus 34. The label takes 6 before it, 6 after it and 22 for the arrow. Without a label its width is 0. | policy |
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

The icon holds a whole small button. Copy its pixels, keeping their transparency.

| # | Destination | Source | Basis |
| --- | --- | --- | --- |
| Q1 | columns 0 to 2 | the same column | measured |
| Q2 | columns 3 to `W − 23` | column 3 | measured |
| Q3 | the last 22 columns | columns 8 to 29, in order | measured |
| Q4 | rows 0 to 3 | the same row | measured |
| Q5 | the last 4 rows | rows 11 to 14, in order | measured |
| Q6 | rows between, in the last 22 columns | With `u = floor((H − 15) / 2)`, row `y − u` where that is 4 to 10. Otherwise row 4. | measured |
| Q7 | rows between, in every other column | row 4 | measured |

Q6 moves the arrow with the height without stretching it. Q7 keeps two marker pixels out
of the result. Those markers give the label colors: ink at (7, 7) and shadow at (6, 7).
A marker that is not fully opaque is missing. Without ink there is no label. Without
a shadow marker there is no shadow.

## Label

| # | Rule | Basis |
| --- | --- | --- |
| L1 | One line. The pen starts at x = 6, in both kinds of button. | measured |
| L2 | The baseline is `floor((H − (ascent + descent)) / 2) + ascent`. | measured at 12 px |
| L3 | Draw the shadow or emboss first, one pixel right and down, then the ink. | measured |
| L4 | Clip both to x from 6 to `W − 22` and to the control's height. | policy |
| L5 | Use the push button's font family, browser metrics and glyph drawing. | policy |

## Failures and lifetime

| # | Requirement |
| --- | --- |
| F1 | Artwork that fails to load or decode rejects the call. It is never reported as `null`. |
| F2 | Unsupported face metadata rejects, as it does for push buttons. |
| F3 | A disposed theme, or one disposed before the result settles, rejects with an `AbortError`. |
| F4 | Read the options and capture every asset before the first asynchronous step. |
| F5 | The buffer belongs to the caller. Changing it affects neither the theme nor a later call. |
| F6 | Owned and URL-backed themes give the same pixels. |

## Not covered

- **Unmeasured:** the disabled state, heights other than 20 and pop-ups wider than 224.
  They follow the same rules by policy.
- **Unused artwork:** the arrow-only buttons (−8202 to −8200, −8216 to −8214), the
  small arrow glyphs (−8196 to −8194) and −8193 to −8191. We have not seen
  when Kaleidoscope draws them.
- **Elsewhere:** native type, keyboard focus and opening the menu. The procedural
  `platinumPopupMenu` and the face of a promoted `<select>` do not change.
