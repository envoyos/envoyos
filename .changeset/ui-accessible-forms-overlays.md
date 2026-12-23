---
"@envoyos/ui": minor
---

Forms, menus and references are easier to use with a keyboard and a screen reader.

- **Breaking:** `ViewLayout` ids are now `"table" | "board" | "timeline"`, and `LayoutPicker` no longer takes `"Default"`. Saved display settings that hold the old ids fall back to the defaults.
- `Form` announces field errors once, through the field it focuses, and focuses the invalid control first. `FormSummary` names each field beside its message and keeps its alert for the form error. An edit during an async `validate` is announced. `FormState` has a new `labels` field.
- Checked and selected menu rows no longer look like the keyboard highlight, the menu search ignores the Enter that ends an IME composition, and reduced motion keeps the spinner turning and the kit's fades.
- `ReferenceChip` shows a visible stale mark, falls back to "Untitled", keeps its state glyph beside an app icon, and links the whole chip. `ReferencePicker` takes `error` and `onRetry` and announces its search state.
- `CopyButton` copies on insecure origins without the Clipboard API, and a repeat copy restarts its reset and is announced again.
- `format` returns "—" for instants outside the Date range, falls back to the device locale and zone for bad settings, and shows "Under -$0.01" for tiny negative amounts.
- `TimePicker` split mode waits for both the hour and the minute before it commits.
- New `UiLabels` keys: `submitAgain`, `sort`, `filterMode`, `displayOptionsChanged`. Popover close buttons and select search read `UiLabels`. Close buttons, joined button groups and file inputs mirror in right-to-left layouts.
- `AlertDialogAction` calls a caller's `onPointerDown`. `AlertDialogHeader`, `ComboboxField`, `CarouselControls`, `CommandFooter` and `DisplayProperties` pass through other `div` props. `NavigationMenuLink` accepts a node as `title`.
