/**
 * The API Console's preview serves: the operator API, and the setup that Console shares with Home.
 * @stability unstable
 * @since 0.0.1
 */
import { setup } from "@envoyos/api/Setup"
import { EnvoyosApi } from "@envoyos/client/Atoms"

/**
 * Every group a Console screen calls.
 * @stability unstable
 * @category definition
 * @since 0.0.1
 */
export const ConsoleApi = EnvoyosApi.add(setup)
