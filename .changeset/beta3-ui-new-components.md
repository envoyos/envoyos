---
"@envoyos/ui": minor
---

New components and hooks, each at its own entry point:

- `@envoyos/ui/reference-chip`: `ReferenceChip` shows a record from another app inline, with its app icon and title, or says why it cannot (`loading`, `missing`, `denied`, `unavailable`). `href` makes it a link. It renders the `ReferenceView` that `useReference` from `@envoyos/react/References` returns.
- `@envoyos/ui/reference-picker`: `ReferencePicker` is a search field for choosing a record in any app. You run the search and pass `options` (`ReferenceOption`: `key`, `title`, `app`, `icon`) and `query`. It calls `onSelect` with the option picked.
- `@envoyos/ui/copy-button`: `CopyButton` copies `value`, shows a copied state and hands failures to `onCopyError`.
- `@envoyos/ui/media-query`: `useMediaQuery(query)`.
- `@envoyos/ui/color-picker`: `ColorPicker` edits an sRGB hex value with the keyboard, a swatch or a slider.
- `@envoyos/ui/file-input`: `FileInput`, the browser file chooser styled for drop zones and upload buttons.
- `@envoyos/ui/text-morph`: `TextMorph` morphs between text values with the kit's easing.
- `@envoyos/ui/search-field`: `SearchField` and `InputClear`.

Smaller additions:

- `Button` takes `variant="unstyled"` and `size="custom"` for a custom surface that keeps the press, pending and haptic behavior.
- `Progress` takes `tone="danger"` for a failed task and `tone="neutral"` for a canceled one, which keep their colour at 100%. The `ink` and `accent` tones now turn green when complete.
- `TimePicker` takes `hourCycle`. It now shows a 24-hour clock unless `hourCycle` or the `FormatProvider` settings say otherwise, and `twelveHour` is gone.
- `Status` has `online`, `away` and `offline` kinds. `toneOf`, `statusColor` and `StatusTone` expose each kind's tone and colour.
- `Toaster` toasts have a close button and buzz once when they first appear.
- `AlertDialogHoldAction` takes `armedLabel`, shown after a click without a hold until a second click confirms, so keyboard and screen reader users can confirm too.
- `Textarea` and `NumberInput` take `size`. `Empty`, `GroupedList` and `StatusDistribution` take a heading `level`. `AccordionPanel` and `CollapsiblePanel` take `panelClassName`, and `AutocompleteInput` takes `inputClassName`.
- `useHapticHandler` wraps a handler so it buzzes before it runs.

Affected: `@envoyos/ui/time-picker#twelveHour`.
