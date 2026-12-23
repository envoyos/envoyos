# @envoyos/ui

The EnvoyOS UI kit: React controls, overlays, menus, tables, charts, icons, illustrations and theme tokens, styled with Tailwind CSS 4. Behavior and accessibility come from `@ui-sdk/react`. Each component has its own entry point. The kit needs no EnvoyOS runtime, account or server.

Home, Console and Share use it. An app owns its UI: it can build on this kit, wrap it or keep its own components. `envoyos create app` includes the kit unless you pass `--custom` or `--headless`.

## Install

```sh
pnpm add @envoyos/ui react react-dom
pnpm add -D tailwindcss @tailwindcss/vite
```

The peers are `react` and `react-dom` `^19.3.1`. Use the same version for both. Add `tailwindcss()` from `@tailwindcss/vite` to your Vite plugins.

## Set up the styles

Import one stylesheet from your browser entry:

```css
@import "@envoyos/ui/system.css";
@source "./";
```

`system.css` brings Tailwind, the kit's layers, the Inter font, the color tokens, focus styles and dark mode. It scans every shipped component, so the output contains classes for all of them. The `@source` line scans your own files too. Adjust its path when the stylesheet sits outside your source folder.

For a smaller output, import `@envoyos/ui/tailwind.css` instead. It scans nothing, so add an `@source` line for your files and for the kit files you render.

## Build a form

```tsx
import { FieldLabel } from "@envoyos/ui/field"
import { Form, FormField, FormFieldError, FormSubmit, FormSummary } from "@envoyos/ui/form"
import { Input } from "@envoyos/ui/input"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { initializeTheme } from "@envoyos/ui/theme-preference"
import { toast, Toaster } from "@envoyos/ui/toast"
import { createRoot } from "react-dom/client"

declare const save: (values: Record<string, unknown>) => Promise<boolean>

function RenameForm() {
  return (
    <Form
      validate={(values) => String(values.name).trim() === "" ? { name: "Enter a name." } : undefined}
      onSubmit={async (values) => {
        if (!(await save(values))) return { form: "Couldn't save. Try again." }

        toast.success("Name saved")
        return undefined
      }}
    >
      <FormSummary />
      <FormField name="name">
        <FieldLabel>Name</FieldLabel>
        <Input />
        <FormFieldError />
      </FormField>
      <FormSubmit>Save</FormSubmit>
    </Form>
  )
}

initializeTheme()

createRoot(document.getElementById("root")!).render(
  <>
    <ThemeSwitch labels />
    <RenameForm />
    <Toaster />
  </>
)
```

`Form` tracks pending state and field errors. It focuses the first invalid control and announces its error once. An edit during an asynchronous `validate` cancels that submission and says so. Mount `Toaster` once per page.

## Theme, text and haptics

- Call `initializeTheme()` from `@envoyos/ui/theme-preference` before React mounts. That module imports no components, so it stays light in an entry chunk. `ThemeSwitch` from `@envoyos/ui/theme` lets the user pick light, dark or system. The choice is stored per origin. An app with its own storage key calls `createThemeStore`.
- To paint the stored theme before the first frame, add `themeBoot()` from `@envoyos/ui/theme-boot` to your Vite plugins. It injects an inline script, so a Content Security Policy must allow its hash.
- `UiLabelsProvider` from `@envoyos/ui/labels` replaces the kit's English text. Pass a stable object, such as a module constant.
- `HapticsProvider` from `@envoyos/ui/haptics` turns on haptic feedback. Without it the kit stays silent.
- `FormatProvider` from `@envoyos/ui/format-provider` sets the locale, time zone and hour cycle for displayed values. `makeFormat` from `@envoyos/ui/format` formats outside React.

Dialogs, popovers and menus take `presentation`. The default, `auto`, shows a swipeable sheet on small touch screens. Composed parts take a `render` prop to swap the rendered element.

## Entry points

Import each module from its own subpath, for example `@envoyos/ui/button`.

- Actions: `button`, `button-group`, `icon-button`, `copy-button`, `toggle`, `toggle-group`, `segmented-control`, `kbd`.
- Forms: `form`, `field`, `label`, `input`, `textarea`, `number-input`, `otp-input`, `password-input`, `search-field`, `file-input`, `checkbox`, `radio-group`, `switch`, `slider`, `select`, `native-select`, `combobox`, `autocomplete`, `date-picker`, `calendar`, `time-picker`, `color-picker`, `reorder-list`.
- Overlays and menus: `dialog`, `alert-dialog`, `drawer`, `sheet`, `popover`, `hover-card`, `tooltip`, `dropdown-menu`, `context-menu`, `menubar`, `command`, `navigation-menu`.
- Feedback and status: `alert`, `toast`, `progress`, `meter`, `spinner`, `skeleton`, `empty`, `badge`, `status`, `status-distribution`, `project-status`.
- Data: `table`, `data-table`, `chart`, `donut-chart`, `sparkline`, `timeline`, `filter-menu`, `sort-menu`, `display-menu`, `view-icon`.
- Content and layout: `card`, `item`, `avatar`, `identifier`, `reference-chip`, `reference-picker`, `typography`, `text-morph`, `morph`, `accordion`, `collapsible`, `carousel`, `aspect-ratio`, `scroll-area`, `separator`, `resizable`, `tabs`, `toolbar`.
- Navigation: `breadcrumb`, `pagination`, `sidebar`, `sidebar-menu`.
- Artwork: `icons`, `logo`, `provider-mark`, `illustration`, and the drawing groups `illustrations/identity`, `illustrations/infrastructure`, `illustrations/library`, `illustrations/lifecycle`, `illustrations/operations` and `illustrations/workspace`. `illustrations/catalog` bundles every drawing and is meant for galleries.
- Theme and providers: `theme`, `theme-preference`, `theme-boot`, `labels`, `haptics`, `format`, `format-provider`, `media-query`.
- Helpers: `lib/cn`, `lib/motion`, `lib/shortcut` (`useShortcut`) and `lib/data-chart`.
- Styles: `system.css`, `tailwind.css`, `styles.css` (tokens and base rules without Tailwind) and `dark.css` (dark tokens, already part of `styles.css`).

## Interaction rules

- Use a named button for an action and a link for navigation. Keep row actions separate from the record link.
- Align labels and inputs to the left. Use `Select` for short lists and `Combobox` for searchable ones. Show units beside numeric fields. Convert display amounts to storage units once, at the request boundary.
- Keep input intact after a failed write. After the server acknowledges a write, refresh dependent queries, close the editor and restore focus. Keep a one-time secret open until the recipient copies it.
- Show progress during transfers. Offer pause or cancel only while the operation can still stop. Announce success after verification.
- `DataTable` needs stable `columns` and, when `selectable`, a `rowLabel`. Its letter shortcuts act only while focus is in the table.

## Work on the kit

These commands run from the root of the [EnvoyOS repository](../../README.md).

- `pnpm preview:uikit` opens the [catalog](../../apps/uikit/README.md) at http://localhost:4000. Check each control on a page, in a dialog and in a popover.
- `pnpm --filter @envoyos/ui test` runs the unit and Chromium tests. `pnpm test:browser UiKit.spec.ts` runs the catalog checks.
- `pnpm --filter @envoyos/ui build` writes the declarations, JavaScript and provider artwork to `dist`. `pnpm test:consumer` packs the published packages and checks a generated app against them. It needs Docker.

## Stability

Every export is `@stability unstable` during the beta. Breaking changes can land in any beta release.
