# UI kit

`@envoyos/uikit` is the catalog site for [@envoyos/ui](../../packages/ui/README.md), plus the shared host pieces from `@envoyos/react-host`, such as the launcher and the access panel. Every page shows live examples whose source is the code that runs. Use it to check a component's states, both themes and keyboard focus before you use it in Home, Console, Share or an app.

The package is private. A deployment serves it at `ui.<domain>` only when developer tools are on.

## Run it

```sh
pnpm preview:uikit
```

This runs Vite on [localhost:4000](http://localhost:4000/). `pnpm --filter @envoyos/uikit build` writes `dist/web`. `pnpm build` also builds it and checks its landing against the budget in [System.ts](../../scripts/web/System.ts). `WEB_APPS=uikit` limits that build to the catalog.

Add `?preview=card`, `dialog`, `nested` or `popover` to a page URL to render its examples alone inside that container. Use it to check spacing, clipping and focus return.

## Add a page

[registry.ts](src/registry.ts) finds pages by path. `src/pages/<section>/<slug>.tsx` becomes `/<section>/<slug>`, where the section is `brand`, `foundations` or `components`. A file in any other folder fails at load.

Each page exports a `meta` object and a default component. Write `meta` as an object literal: a Vite plugin copies it so navigation can read titles without loading the pages. `group` places the page in one of the sidebar groups listed in `registry.ts`, and `order` sorts it within the group.

Put each demo in its own module under `src/examples/<slug>/` and import it with `?example`. The import gives the component and its `source`, which the page shows beside the demo:

```tsx
// src/examples/badge/Status.tsx
import { Badge } from "@envoyos/ui/badge"

export default function Status() {
  return <Badge tone="live" dot>Published</Badge>
}
```

```tsx
// src/pages/components/badge.tsx
import { Preview, Section } from "../../docs/kit.tsx"
import Status, { source as statusSource } from "../../examples/badge/Status.tsx?example"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = { title: "Badge", group: "Feedback", order: 3, lead: "Short status pills." }

export default function BadgePage() {
  return (
    <Section title="Status">
      <Preview code={statusSource}>
        <Status />
      </Preview>
    </Section>
  )
}
```

The snippets above leave out TSDoc for brevity. Give the module, `meta` and the page component TSDoc with `@stability unstable`, as the other pages do, or `pnpm typecheck` reports `meta` for exposing an unstable type.

An example may import only what an app can: `react`, `@envoyos/ui/*`, `@envoyos/react-host/*`, `effect`, `@tanstack/react-form` and `@tanstack/react-router`. Any other import, including a relative one, fails the build ([vite.config.ts](vite.config.ts)). [kit.tsx](src/docs/kit.tsx) also has `PropsTable`, `Specimen`, `CodeBlock` and `Note` for the page itself.

Show the normal state beside the loading, disabled, empty and error states a caller must handle. Include one long label to expose sizing problems.

## Test

```sh
pnpm exec vitest run apps/uikit/src/test/unit
pnpm test:browser --project kit
```

The unit tests fail when a page passes a hand-typed string to `Preview` or when a props table states a control height the tokens do not set. The browser checks in [UiKit.spec.ts](../e2e/specs/UiKit.spec.ts) start their own catalog server on port 4167 and need no stack. They also drive [controls.html](controls.html), a development-only page that mounts the fixtures in [src/test/Controls.tsx](src/test/Controls.tsx).
