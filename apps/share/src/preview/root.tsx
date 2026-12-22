/**
 * The preview entry. It builds the scenario's preview for the life of the tab, then renders the production screen
 * over the served API beside the panel. The page loads this module only behind `?preview`.
 * @stability unstable
 * @since 0.0.1
 */
import { RegistryContext } from "@effect/atom-react"
import { Panel } from "@envoyos/preview/Panel"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as KeyValueStore from "effect/persistence/KeyValueStore"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as Scope from "effect/Scope"
import { createRoot } from "react-dom/client"

import { useShareState } from "../features/share/hooks/useShareState.ts"
import { ShareScreen } from "../features/share/screens/ShareScreen.tsx"
import type { Scenario } from "./cast.ts"
import { connectPanel, install, preview } from "./install.ts"
import { sections } from "./panel/sections.tsx"

function PreviewShare({ fragment }: { readonly fragment: string }) {
  const view = useShareState(fragment)

  // Signing in belongs to Home; the link opens this preview again in a new tab instead.
  return <ShareScreen {...view} links={{ signIn: location.pathname + location.search }} />
}

// File links point at storage on the page's own origin. Preview answers them through its own fetch, so a click never
// reaches the dev server, and hands the browser the file as a local blob.
const serveFileLinks = (fetch: typeof globalThis.fetch) => (event: MouseEvent) => {
  const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null
  if (!(anchor instanceof HTMLAnchorElement)) return

  const url = new URL(anchor.href)
  if (url.origin !== location.origin || !url.pathname.startsWith("/storage/")) return

  event.preventDefault()
  void fetch(url.href).then((response) => response.ok ? response.blob() : undefined).then((blob) => {
    if (!blob) return

    const opened = document.createElement("a")
    opened.href = URL.createObjectURL(blob)
    if (anchor.hasAttribute("download")) opened.download = anchor.download || "shared"
    else opened.target = "_blank"
    opened.click()
    window.setTimeout(() => URL.revokeObjectURL(opened.href), 60_000)
  })
}

const program = Effect.fnUntraced(function*(container: HTMLElement, scenario: Scenario) {
  const registry = AtomRegistry.make()
  // The tab keeps its preview until it closes, so the scope is never closed.
  const scope = yield* Scope.make()
  const layer = preview(scenario).pipe(Layer.provideMerge(KeyValueStore.layerStorage(() => sessionStorage)))
  const context = yield* Layer.buildWithScope(layer, scope)
  const { fetch, fragment } = yield* install(registry).pipe(Effect.provideContext(context), Scope.provide(scope))
  const panel = yield* connectPanel.pipe(Effect.provideContext(context))

  document.addEventListener("click", serveFileLinks(fetch))
  createRoot(container).render(
    <>
      <RegistryContext.Provider value={registry}>
        <PreviewShare fragment={fragment} />
      </RegistryContext.Provider>
      <Panel preview={panel} sections={sections} />
    </>
  )
})

/**
 * Start the preview of `scenario` in `container`. The build bundles this module on its own, so it is an entry point
 * with its own runtime.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const start = (container: HTMLElement, scenario: Scenario) => {
  // oxlint-disable-next-line eslint/no-restricted-properties -- the preview bundle's entry point launches its runtime
  Effect.runFork(program(container, scenario))
}
