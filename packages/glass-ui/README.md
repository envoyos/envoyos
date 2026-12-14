# Glass UI

This package re-exports unmodified [LiquiKit registry](https://liquikit.dev/r/registry.json) components for React 19 browser apps. Use a bundler that loads CSS imports, such as Vite.

```tsx
import { Button, GlassPane, GlassThemeProvider } from "@envoyos/glass-ui"

export function Example() {
  return (
    <GlassThemeProvider theme="dark">
      <GlassPane radius={24}>
        <Button variant="prominent" onClick={() => history.back()}>Go back</Button>
      </GlassPane>
    </GlassThemeProvider>
  )
}
```

The [entry point](src/index.ts) lists the installed components. To update them, download each matching item from `https://liquikit.dev/r/<name>.json` and follow its `registryDependencies`. Save each file's content under `src/registry` using the path after `liquikit/` in its target. Keep the source and styles intact. Check the dependencies and [MIT notice](NOTICE), then run `pnpm test:consumer` from the workspace root.
