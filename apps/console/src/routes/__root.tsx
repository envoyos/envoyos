/**
 * Browser context for an authenticated session or isolated preview.
 * @stability unstable
 * @since 0.0.1
 */
import { createRootRouteWithContext, Link } from "@tanstack/react-router"
import type { AtomRegistry } from "effect/reactivity"

import type { bind } from "../lib/atomRegistry.ts"

/**
 * A registry lives for exactly one mounted Console.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export interface ConsoleContext {
  readonly operator: ReturnType<typeof bind>
  readonly scenario: string | null
  readonly origin: string
  /** The operator registry, for route loaders that `preload` feature atoms. */
  readonly registry: AtomRegistry.AtomRegistry
}

/**
 * Common parent for overview and resource pages. Unknown paths inside the shell match `/_app/$`; this fallback only
 * answers outside it.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createRootRouteWithContext<ConsoleContext>()({
  notFoundComponent: () => (
    <main className="grid min-h-dvh place-content-center gap-3 text-sm">
      <h1>This page doesn’t exist.</h1>
      <Link className="text-accent hover:underline" to="/" search>Go to the overview</Link>
    </main>
  )
})
