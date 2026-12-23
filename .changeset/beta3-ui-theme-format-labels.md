---
"@envoyos/ui": minor
---

The kit has one formatter, one labels provider and a theme store you can configure.

- **Breaking:** `THEME_BOOT_SCRIPT` is gone. Add the `themeBoot()` Vite plugin from `@envoyos/ui/theme-boot` to put the boot script in `index.html`, or inline `themeBootScript()` yourself. With no stored choice, the script uses `data-default-theme` on `<html>`, then the system theme. It sets `data-accent` only when you pass `accentKey`.
- `createThemeStore({ storageKey, accentKey })` makes a theme store with its own storage key. `themeStore` uses `workspaceTheme`, the key the platform apps share. `useTheme`, `bindTheme` and `initializeTheme` stay in `@envoyos/ui/theme`, and `@envoyos/ui/theme-preference` holds them without `ThemeSwitch`.
- `@envoyos/ui/format` adds `makeFormat(settings)`, which formats times, dates, ranges, durations, sizes, money, numbers and percents for one locale, time zone and `hourCycle`. Money is in microdollars, and sizes use 1,024 multiples labelled KB, MB and GB. Wrap the app in `FormatProvider` from `@envoyos/ui/format-provider` and call `useFormat()`. The default is a 24-hour clock in the device's locale and time zone. Kit components format through it, and `compactNumber` is gone: use `compact`.
- `@envoyos/ui/labels` adds `UiLabelsProvider`, which replaces the kit's built-in English text. Pass a partial `UiLabels`, and any key you leave out keeps its English default.
- **Breaking:** every control takes its height from `--control-xs` (20px), `--control-sm` (24px), `--control-md` (32px) and `--control-lg` (40px), and `md` and `lg` grow to `--control-touch` (44px) on touch screens. So one size now means one height across buttons, inputs, selects, toggles and segmented controls, and several heights changed. For example, `Button` `md` grows from 28px to 32px and `lg` from 32px to 40px. Check dense layouts. Status marks read the `--status-*` tokens.
- **Breaking:** the unused `--animate-shake`, `--animate-shimmer`, `--color-beige`, `--color-x-link`, `--ease-anticipate`, `--ease-out-quint`, `--ease-overshoot`, `--ease-sheet`, `--project-planned` and `--project-progress` tokens are gone.
- `@envoyos/ui/tailwind.css` loads Tailwind with the kit's layers and theme but scans no files. Pair it with `@source` for the kit files your app renders. `@envoyos/ui/system.css` now scans the published `dist`, so its classes are found outside the workspace.

Affected: `@envoyos/ui/theme#THEME_BOOT_SCRIPT`, `@envoyos/ui/lib/data-chart#compactNumber`, `@envoyos/ui/button#buttonVariants`.
