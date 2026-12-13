# Tide components

Tide imports these React components as source. UI SDK provides control behavior. [index.css](src/styles/index.css) supplies the theme. Import each component through its package entry, such as `@envoyos/tide-ui/button`.

Follow [the web stylesheet](../web/src/styles.css) for the CSS import order and Tailwind source path. Mount `HapticsProvider` and one `Toaster` in the [root route](../web/src/routes/__root.tsx). Respect reduced motion when adding transitions.

Run `pnpm preview:tide-uikit` at the repository root to inspect the [catalog](../uikit/README.md). Run `pnpm test:tide:browser` for Chromium checks of controls and extension interactions.

## Use a component

```tsx
import { Button } from "@envoyos/tide-ui/button"

export function SaveDraft({ saving }: { saving: boolean }) {
  return <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save draft"}</Button>
}
```

Place this control inside the form that owns the draft. Keep the request and error state with the form so the same button works in a page or a dialog.

## Check an integration

If a control responds to clicks but looks unstyled, compare the consuming app's Tailwind source paths and CSS imports with Tide's. If a dialog loses keyboard focus, reproduce it in the catalog with the same trigger and close action. Fix shared behavior here and keep product decisions in the web app.
