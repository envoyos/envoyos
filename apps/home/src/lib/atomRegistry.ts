/**
 * Keep launcher queries and pending edits within one verified desktop.
 * @stability unstable
 * @since 0.0.1
 */
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import type { SystemBootstrap } from "@envoyos/client/Client"
import { origins } from "@envoyos/react/Branding"
import { createRuntime } from "@envoyos/react/Runtime"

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
  if (session) runtime.registry.set(apiConnectionAtom, { origin: origins("home").api, csrf: session.csrf })
  return runtime
}
