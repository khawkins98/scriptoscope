# Opaque color icon inputs for a theme load

This is an opt-in browser loader contract. It has no family selection rules
and makes no claim about historical rendering.

A host may need the color under a clear mask pixel. For example, a small
palette image can store text colors in transparent cells. A canvas image
cannot reliably carry those colors. The archive converter already prepares
an opaque companion for a requested color icon deeper than one bit.

The option is `opaqueCicnIds`, a readonly list of signed color icon IDs.

| Entry point | Required behavior |
| --- | --- |
| `loadKaleidoscopeScheme`, `loadOwnedKaleidoscopeScheme` | Add the IDs to the icon blit IDs this load would otherwise use. Those are the explicit `iconBlitCicnIds` when supplied (including an empty list) and the engine defaults when not. |
| `loadTheme`, `loadOwnedTheme` (`ThemeLoadOptions`) | Forward the request to the archive loader. Compute no union here. |
| `createThemeResolver`, `createOwnedThemeResolver` (`ThemeBootstrapOpts`) | Apply the request to every bundle the resolver loads, including its base. Registered themes are borrowed and stay unchanged. |

| Input | Required behavior |
| --- | --- |
| Omitted or empty | Preserve the existing loader inputs exactly. |
| Explicit `iconBlitCicnIds: undefined` | Unchanged. That load prepares no icon blits by default, so the added IDs are the whole list. |
| Any iterable, from untyped code | Accept it at every entry point. |
| Null options, from untyped code | The archive loaders keep accepting them. Other entry points never did. |
| IDs | Keep the existing order, append new IDs and ignore repetitions. |
| Missing requested resource | Keep ordinary missing-resource behavior. Do not synthesize art. |
| List changed after the call | No effect. Copy it before the first asynchronous suspension. A resolver copies it once, when created. |

The generic conversion core keeps its own options and must not receive
`opaqueCicnIds`. Use its existing preparation and asset ownership. Keep
one-bit behavior, display conversion, metadata, origin, base ownership,
disposal and all other loader defaults. A later load must never inherit
additional requests.
