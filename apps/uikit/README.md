# Platform UI catalog

Browse the components used by Home, Share, and Console. Run `pnpm preview:uikit` at the repository root and open the [catalog](http://localhost:4000/).

[registry.ts](src/registry.ts) discovers `src/pages/<section>/<slug>.tsx`. Export a `PageMeta` value named `meta` and a default component. Check keyboard focus and both themes in the catalog before using a new [shared component](../../packages/ui/README.md) in an app.

For Tide components, use the [Tide catalog](../../modules/tide/uikit/README.md).

## Try a control

Open the [button examples](http://localhost:4000/components/button). Use **Preview** to isolate an example. Switch between the card, dialog, and popover to check spacing, clipping, and focus. Press Escape to close an overlay and confirm focus returns to its trigger.

## Add an example

For a page at `src/pages/components/example.tsx`, start with this module. Replace the button with the shared control you want to demonstrate.

```tsx
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = { title: "Example", group: "Controls" }

export default function Example() {
  return <button type="button" disabled>Saving…</button>
}
```

Show the normal state alongside any loading, disabled, and error states a caller must handle. Use short labels and one unusually long label to expose sizing problems.
