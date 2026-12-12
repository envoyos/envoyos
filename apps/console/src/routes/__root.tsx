/**
 * Browser context for an authenticated session or isolated preview.
 * @stability unstable
 * @since 0.0.1
 */
import { createRootRouteWithContext } from "@tanstack/react-router"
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
}

/**
 * Common parent for overview and resource pages.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createRootRouteWithContext<ConsoleContext>()({
  notFoundComponent: () => (
    <main className="grid min-h-dvh place-content-center gap-3 text-sm">
      <h1>Page not found</h1>
      <a className="text-accent hover:underline" href="/">Back to overview</a>
    </main>
  )
})
