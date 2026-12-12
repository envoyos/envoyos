# @envoyos/tide-uikit

The documentation site for [`@envoyos/tide-ui`](../ui), tide's component library: foundations (colour, type, depth,
spacing, icons, motion, easing, haptics) and a page per component with live demos, code and props.

Vite + React 19 + TanStack Router (code-based routes). Pages are discovered with `import.meta.glob`:
add `src/pages/<section>/<slug>.tsx` exporting `meta: PageMeta` and a default component,
and it appears in the sidebar under `meta.group`. Page building blocks (`Section`, `Preview`,
`CodeBlock`, `PropsTable`, `Specimen`, `Note`) are in `src/docs/kit.tsx`.

```sh
pnpm --filter @envoyos/tide-uikit dev     # http://localhost:4006
pnpm --filter @envoyos/tide-uikit typecheck
```
