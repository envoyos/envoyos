---
"@envoyos/ui": minor
---

Collection menus, illustrations and a few duplicate exports changed shape. Update these call sites:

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
