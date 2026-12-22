/**
 * Keep launcher queries and pending edits within one verified desktop.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { origins } from "@envoyos/react/Branding"
import { createRuntime } from "@envoyos/react/Runtime"
import * as Requests from "@envoyos/telemetry-browser/Requests"

/**
 * Bind Home preferences and widget requests to the current browser grant.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export function homeRuntime(session?: SystemBootstrap) {
  const runtime = createRuntime({
    app: "home",
    principal: session?.actor.id ?? "local",
    grantRevision: session?.revision ?? "local"
  })
  if (session) {
    runtime.registry.set(apiConnectionAtom, {
      _tag: "Live",
      origin: origins("home").api,
      csrf: session.csrf,
      observe: Requests.observe(Requests.page)
    })
  }
  return runtime
}
