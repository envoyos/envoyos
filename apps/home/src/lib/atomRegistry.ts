/**
 * Only the public API origin is available to the launcher.
 * @stability unstable
 * @since 0.0.1
 */
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import { origins } from "@envoyos/react/Branding"
import { createRuntime } from "@envoyos/react/Runtime"

/**
 * Home obtains the session proof only for its own preferences.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const runtime = createRuntime({ app: "home", principal: "browser", grantRevision: "summary" })

runtime.registry.set(apiConnectionAtom, { origin: origins("home").api })
