# @envoyos/tide-ui

tide's component library. Behaviour and accessibility come from
[ui-sdk](https://ui-sdk.dev) (`@ui-sdk/react`, `@ui-sdk/core`); styling is Tailwind v4 on the tokens in
`src/styles/index.css`, taken from Family and ConnectKit. Motion uses `motion`, text changes use `torph`,
skeletons use `skullet`, and presses tap back on phones through `web-haptics`.

Private and source-only: apps import `.tsx` directly, there is no build.

## Use it

```css
/* the app's global stylesheet, in this order */
@import "@ui-sdk/core/layer.css";
@import "tailwindcss";
@import "@envoyos/tide-ui/styles.css";

@source "../../../packages/ui/src";
```

```tsx
import { Button } from "@envoyos/tide-ui/button"
import { HapticsProvider } from "@envoyos/tide-ui/haptics"
import { ease, spring, transition } from "@envoyos/tide-ui/lib/motion"
```

Each component is its own entry (`@envoyos/tide-ui/<name>`). Wrap the app in `HapticsProvider`, and mount
`<Toaster />` from `@envoyos/tide-ui/toast` once.

Every component and token is documented, with live demos, in [`apps/uikit`](../../apps/uikit).

## Conventions

- Wrap the ui-sdk part, keep its props, and take `className` as a string merged with `cn`.
- Triggers accept `buttonVariants` props (`variant`, `size`, `shape`, `block`).
- Enter and exit with `data-starting-style` / `data-ending-style` (`starting:` / `ending:` variants) so
  ui-sdk keeps the element mounted until the exit finishes.
- `react-perf` lint is on: hoist objects and arrays to module scope, memoise handlers.
- Respect `prefers-reduced-motion`: snap morphs, slow loops.

## Commands

```sh
pnpm --filter @envoyos/tide-ui test
```
