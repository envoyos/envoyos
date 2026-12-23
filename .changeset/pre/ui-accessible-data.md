---
"@envoyos/ui": patch
---

Tables, tabs, charts and status marks work better with assistive technology. `Table` parts name their roles so a stacked table keeps its columns in Safari. DataTable letter shortcuts now need focus in the table, a status region announces search counts, selection counts and loading, and rows report their position in a virtual table. `TabsPanels` keeps the tallest panel's height as documented. Focus that was drawn only with a shadow also shows in forced colors. A `DonutChart` without a legend lists its segments for screen readers. `RadialGauge` speaks its value and caption once. `AvatarGroup size` now sizes its avatars and names the `+N` chip. `NameCard` formats its count and agrees the word with it. Collapsed `SidebarSearch` closes the rail again when you leave it empty. `statusKindOf` maps `canceled`, `cancelled` and `offline` to their own kinds.

Breaking: the `members` label is now a function of the count. New labels: `loadingRows` and `moreCount`.

Affected: `@envoyos/ui/labels#UiLabels`.
