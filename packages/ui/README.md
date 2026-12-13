# UI kit

The UI kit provides React components, typography, color tokens and interaction styles shared across the platform. Use the component catalog to try a control before adding it to an application.

## Use a shared control

In the stylesheet beside the application source, import the shared styles and tell Tailwind where to find the app's class names.

```css
@import "@envoyos/ui/system.css";
@source "./";
```

Import a component from its package subpath. Give the action a visible label and set its button type explicitly when placing it in a form.

```tsx
import { Button } from "@envoyos/ui/button"

export function SaveButton() {
  return <Button type="submit">Save changes</Button>
}
```

## Where to make changes

Home, Share, and Console import the shared controls and theme. [system.css](src/system.css) combines the UI SDK layer, Tailwind, tokens, and account styles. A new app must include its own source directory in Tailwind's scan. See [Console's stylesheet](../../apps/console/src/styles.css).

Use [branding.tsx](src/branding.tsx) for deployment artwork and [app-label.tsx](src/app-label.tsx) for application labels. Keep app-specific layouts in the app. Run `pnpm preview:uikit` at the repository root to check changes in the [component catalog](../../apps/uikit/README.md).

## Check the result

Tab to the control, activate it with the keyboard and check its disabled state. Compare light and dark themes at phone and desktop widths. If the catalog looks right but app-specific classes have no effect, check the path in `@source`.
