/**
 * Only the public API origin is available to the launcher.
 * @stability unstable
 * @since 0.0.1
 */
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import { createRuntime } from "@envoyos/react/Runtime"

/**
 * Home uses a read-only session without an operator proof.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const runtime = createRuntime({ app: "home", principal: "browser", grantRevision: "summary" })

runtime.registry.set(apiConnectionAtom, { origin: "https://api." + location.host })
