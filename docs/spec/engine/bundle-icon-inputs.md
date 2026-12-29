# Additional color icons for a bundle load

This is an opt-in browser loader contract. It has no family selection rules
and makes no claim about historical rendering.

A host may need the color under a clear mask pixel. For example, a small
palette image can store text colors in transparent cells. A canvas image
cannot reliably carry those colors. The archive converter already prepares
an opaque companion for a requested color icon deeper than one bit.

| Input to `loadTheme` or `loadOwnedTheme` | Required behavior |
| --- | --- |
| `ThemeLoadOptions.extraIconBlitCicnIds` omitted or empty | Preserve the existing loader inputs. |
| Readonly list of signed color icon IDs | Snapshot the requested values before the first asynchronous suspension. Supply the union of the normal engine icon blit IDs and those values to this load only. Preserve existing order and ignore repetitions. |
| Missing requested resource | Keep ordinary missing-resource behavior. Do not synthesize art. |

Use the same preparation and asset ownership as the archive decoder's
`iconBlitCicnIds` option. Its explicit replacement semantics, including
an empty override, stay unchanged. Keep one-bit behavior, display conversion,
metadata, origin, base ownership, disposal and all other loader defaults.
A later load must never inherit additional requests.
