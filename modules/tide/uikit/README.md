# Tide UI catalog

Run `pnpm preview:tide-uikit` at the repository root. Browse the [local catalog](http://localhost:4006/) for live examples of [Tide components](../ui/README.md).

To add a page, create `src/pages/<section>/<slug>.tsx`. Export `meta` with type `PageMeta` and a default React component. [registry.ts](src/registry.ts) groups pages by section and `meta.group`. Use the [documentation components](src/docs/kit.tsx) for examples and property tables.

Run `pnpm --filter @envoyos/tide-uikit typecheck` before opening the new example.

## Document a product interaction

Start with a real state from the [web app](../web/README.md). Reduce it to the props and callbacks the component needs. For example, a draft preview can use a fixed post and a local selection instead of a signed-in session.

For a page in `src/pages/product`, use metadata like this alongside the default component.

```ts
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Draft preview",
  group: "Writing",
  lead: "Review a draft before copying it into the composer."
}
```

Check the example in both themes and with a long post. Verify that the page appears under its group and opens directly after a reload. For a platform-wide component, use the [platform catalog](../../../apps/uikit/README.md).
