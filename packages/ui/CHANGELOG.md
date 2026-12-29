# @envoyos/ui

## 0.1.0-beta.6

No changes in this release.

## 0.1.0-beta.5

### Minor Changes

- d06d015: A simpler Console. Daily pages come first and server pages fold under Advanced. Every page uses the same tables, forms, icons and settings rows, with less text and short names. The UI kit adds `SettingsList`, `SettingsRow`, `InfoTip` and `Disclosure`.

## 0.1.0-beta.4

No changes in this release.

## 0.1.0-beta.3

### Minor Changes

- 0f3eb04: New components and hooks, each at its own entry point:
  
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
- 0f3eb04: Collection menus, illustrations and a few duplicate exports changed shape. Update these call sites:
  
  - Menu callbacks follow `value` / `onValueChange`. `LayoutPicker`, `PropertyPicker`, `ViewMenu`, `FilterMenu` and `FilterChoices` take `onValueChange` instead of `change`, and `DisplayMenu` takes `onReset` instead of `reset`.
  - Menu options are `MenuOption` objects (`{ value, label }`). `ViewMenu`, `FilterMenu` and `FilterChoices` no longer take plain strings, and `plainOptions(values)` builds options from them. `renderValue(label, value)` is now `renderOption(option)`. `PropertyPicker` options use `value` instead of `field`, and `SortMenu` takes `options` instead of `orders` tuples.
  - Each drawing is its own component, such as `IllustrationInbox` from `@envoyos/ui/illustrations/workspace`, so a page ships only the drawings it uses. `Empty`'s `illustration` takes that element instead of a name. `Illustration` wraps drawing children instead of taking `name`. `illustrations` and `illustrationGroups` are gone. `@envoyos/ui/illustrations/catalog` lists every drawing by group in `catalog`, and `IllustrationName` moved there.
  - `Sparkline` comes only from `@envoyos/ui/sparkline` and takes `values` instead of `points`, with optional `color` and `label`. `ToggleGroup` comes only from `@envoyos/ui/toggle-group`. `SearchField` and `InputClear` moved from `@envoyos/ui/input` to `@envoyos/ui/search-field`.
  - An `interactive` `Card` must pass `render` with a link or a button, so the keyboard reaches it.
  - A `selectable` `DataTable` needs `rowLabel`, which names each row's checkbox. Bulk actions and select-all act on visible rows only, and the page survives a data refresh.
  - `IconButton` is built on `Button`. Its `onClick` receives `Button`'s action details, and it takes `Button`'s props apart from `size`, `variant` and `shape`.
  - `Sidebar` renders a `nav` landmark and takes `collapsible="offcanvas"`, which hides it completely. Drag its edge to resize it.
  - `Calendar` no longer exports `calendarGridClass`, `dayClass`, `navButton` or `weekdayClass`. Use `CalendarBody`. The `Moon`, `Play` and `Sun` icon aliases are gone. Use `MoonIcon`, `PlayIcon` and `SunIcon`.
  
  Affected: `@envoyos/ui/display-menu#LayoutPicker`, `@envoyos/ui/display-menu#PropertyPicker`, `@envoyos/ui/display-menu#DisplayMenu`, `@envoyos/ui/filter-menu#ViewMenu`, `@envoyos/ui/filter-menu#FilterMenu`, `@envoyos/ui/filter-menu#FilterChoices`, `@envoyos/ui/sort-menu#SortMenuProps`, `@envoyos/ui/empty#EmptyProps`, `@envoyos/ui/illustration#Illustration`, `@envoyos/ui/illustration#illustrations`, `@envoyos/ui/illustration#illustrationGroups`, `@envoyos/ui/illustration#IllustrationName`, `@envoyos/ui/sparkline#Sparkline`, `@envoyos/ui/chart#Sparkline`, `@envoyos/ui/toggle#ToggleGroup`, `@envoyos/ui/input#SearchField`, `@envoyos/ui/input#InputClear`, `@envoyos/ui/card#CardProps`, `@envoyos/ui/data-table#DataTableProps`, `@envoyos/ui/icon-button#IconButton`, `@envoyos/ui/sidebar#SidebarProps`, `@envoyos/ui/calendar#dayClass`, `@envoyos/ui/icons#Moon`.
- 0f3eb04: The kit has one formatter, one labels provider and a theme store you can configure.
  
  - **Breaking:** `THEME_BOOT_SCRIPT` is gone. Add the `themeBoot()` Vite plugin from `@envoyos/ui/theme-boot` to put the boot script in `index.html`, or inline `themeBootScript()` yourself. With no stored choice, the script uses `data-default-theme` on `<html>`, then the system theme. It sets `data-accent` only when you pass `accentKey`.
  - `createThemeStore({ storageKey, accentKey })` makes a theme store with its own storage key. `themeStore` uses `workspaceTheme`, the key the platform apps share. `useTheme`, `bindTheme` and `initializeTheme` stay in `@envoyos/ui/theme`, and `@envoyos/ui/theme-preference` holds them without `ThemeSwitch`.
  - `@envoyos/ui/format` adds `makeFormat(settings)`, which formats times, dates, ranges, durations, sizes, money, numbers and percents for one locale, time zone and `hourCycle`. Money is in microdollars, and sizes use 1,024 multiples labelled KB, MB and GB. Wrap the app in `FormatProvider` from `@envoyos/ui/format-provider` and call `useFormat()`. The default is a 24-hour clock in the device's locale and time zone. Kit components format through it, and `compactNumber` is gone: use `compact`.
  - `@envoyos/ui/labels` adds `UiLabelsProvider`, which replaces the kit's built-in English text. Pass a partial `UiLabels`, and any key you leave out keeps its English default.
  - **Breaking:** every control takes its height from `--control-xs` (20px), `--control-sm` (24px), `--control-md` (32px) and `--control-lg` (40px), and `md` and `lg` grow to `--control-touch` (44px) on touch screens. So one size now means one height across buttons, inputs, selects, toggles and segmented controls, and several heights changed. For example, `Button` `md` grows from 28px to 32px and `lg` from 32px to 40px. Check dense layouts. Status marks read the `--status-*` tokens.
  - **Breaking:** the unused `--animate-shake`, `--animate-shimmer`, `--color-beige`, `--color-x-link`, `--ease-anticipate`, `--ease-out-quint`, `--ease-overshoot`, `--ease-sheet`, `--project-planned` and `--project-progress` tokens are gone.
  - `@envoyos/ui/tailwind.css` loads Tailwind with the kit's layers and theme but scans no files. Pair it with `@source` for the kit files your app renders. `@envoyos/ui/system.css` now scans the published `dist`, so its classes are found outside the workspace.
  
  Affected: `@envoyos/ui/theme#THEME_BOOT_SCRIPT`, `@envoyos/ui/lib/data-chart#compactNumber`, `@envoyos/ui/button#buttonVariants`.
- 60e5d29: Forms, menus and references are easier to use with a keyboard and a screen reader.
  
  - **Breaking:** `ViewLayout` ids are now `"table" | "board" | "timeline"`, and `LayoutPicker` no longer takes `"Default"`. Saved display settings that hold the old ids fall back to the defaults.
  - `Form` announces field errors once, through the field it focuses, and focuses the invalid control first. `FormSummary` names each field beside its message and keeps its alert for the form error. An edit during an async `validate` is announced. `FormState` has a new `labels` field.
  - Checked and selected menu rows no longer look like the keyboard highlight, the menu search ignores the Enter that ends an IME composition, and reduced motion keeps the spinner turning and the kit's fades.
  - `ReferenceChip` shows a visible stale mark, falls back to "Untitled", keeps its state glyph beside an app icon, and links the whole chip. `ReferencePicker` takes `error` and `onRetry` and announces its search state.
  - `CopyButton` copies on insecure origins without the Clipboard API, and a repeat copy restarts its reset and is announced again.
  - `format` returns "—" for instants outside the Date range, falls back to the device locale and zone for bad settings, and shows "Under -$0.01" for tiny negative amounts.
  - `TimePicker` split mode waits for both the hour and the minute before it commits.
  - New `UiLabels` keys: `submitAgain`, `sort`, `filterMode`, `displayOptionsChanged`. Popover close buttons and select search read `UiLabels`. Close buttons, joined button groups and file inputs mirror in right-to-left layouts.
  - `AlertDialogAction` calls a caller's `onPointerDown`. `AlertDialogHeader`, `ComboboxField`, `CarouselControls`, `CommandFooter` and `DisplayProperties` pass through other `div` props. `NavigationMenuLink` accepts a node as `title`.
- 75f3845: The kit ships less JavaScript. Skeletons draw their bars with the kit stylesheet instead of Skullet, so `SkeletonProvider` no longer takes `reveal`. The checkbox tick and the calendar's month slide are CSS, other animations load `motion`'s features after first paint, and the new `@envoyos/ui/lib/shortcut` module (`useShortcut`) replaces TanStack Hotkeys, ignoring IME composition and leaving plain keys to text fields.

### Patch Changes

- eff84d8: Mark `ClassNameProp` and `WithNode` unstable, like the rest of the beta API.
  
  Affected: `@envoyos/ui/lib/cn#ClassNameProp`, `@envoyos/ui/lib/cn#WithNode`.
- 7610457: `StatusDistribution` items take an optional `label` for the legend text. Without one the legend still humanizes `name`.
- 65b7d23: Tables, tabs, charts and status marks work better with assistive technology. `Table` parts name their roles so a stacked table keeps its columns in Safari. DataTable letter shortcuts now need focus in the table, a status region announces search counts, selection counts and loading, and rows report their position in a virtual table. `TabsPanels` keeps the tallest panel's height as documented. Focus that was drawn only with a shadow also shows in forced colors. A `DonutChart` without a legend lists its segments for screen readers. `RadialGauge` speaks its value and caption once. `AvatarGroup size` now sizes its avatars and names the `+N` chip. `NameCard` formats its count and agrees the word with it. Collapsed `SidebarSearch` closes the rail again when you leave it empty. `statusKindOf` maps `canceled`, `cancelled` and `offline` to their own kinds.
  
  Breaking: the `members` label is now a function of the count. New labels: `loadingRows` and `moreCount`.
  
  Affected: `@envoyos/ui/labels#UiLabels`.

## 0.1.0-beta.2

### Patch Changes

- 347b790: Keep recovery objects isolated, preserve app grants and owner alerts, and process agent events that commit out of order. Bound worker retries by the confirmed lease. Fix Home shortcuts, Console links, Share upload recovery, CLI subdomain checks and scheduled update retries.
  
  Separate request budgets by client and traffic type. Keep background failures identifiable in exported logs, make device revocation safe to repeat, and page through access and audit records in time order.
  
  Keep Console signed in after refused actions and return Google consent to Accounts. Retry Telegram registration in the background, pause stale agent triggers and keep other telemetry panels running if one fails. Limit file processing retries, render PDFs before OCR and handle disabled scanning consistently. Select the latest recovery point for scheduled verification and rehearsals.
  
  Respect per-file Google Drive grants. Rediscover existing Drive targets to refresh their permissions. Restore encrypted host settings on startup and serve the same Home branding with the matching web image.
  
  Keep Home preferences visible during refresh failures and reconnect live updates after transient outages. Preserve sessions during app health changes. Isolate refused worker leases and report invalid job outputs with the new Rejected worker error.
  
  Release expired storage reservations and wait for external search deletions before purging apps. Send an alert when a budget blocks a request. Retry agent turns only after failures classified as uncharged. Stop automatic updates from repeatedly trying the same failed version.
  
  Group repeated integration failures while an alert is unread. Retry webhooks when the connection fails before delivery. Telegram now shows counts on /home in place of /brief and accepts one choice per message. MCP audit records preserve the outcome of work already started.

## 0.1.0-beta.1

No changes in this release.

## 0.1.0-beta.0

### Minor Changes

- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 19f3531: Distribute five version-matched libraries with compiled exports, declarations and npm provenance. Verify signed archive integrity before promoting a release channel.
