/**
 * The requests that confirm the owner from Console.
 * @stability unstable
 * @since 0.0.1
 */
import { systemConfirm } from "@envoyos/api/Confirm"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { confirmAtoms } from "@envoyos/client/ConfirmAtoms"
import { runtime } from "@envoyos/client/Connection"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "./endpointWrite.ts"

/**
 * Confirm with a password or a passkey on the API host (`POST /system/confirm`).
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const consoleConfirm = confirmAtoms(runtime, systemConfirm)

/**
 * Pass when the owner confirmed recently, and ask when not. Run it before a sensitive download: the browser opens
 * that as a link, so its own refusal could not ask.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const confirmRecent = EnvoyosApiClient.runtime.fn<void>()(
  Effect.fnUntraced(function*() {
    const client = yield* EnvoyosApiClient

    return yield* client.systemConfirm["confirm-check"]().pipe(endpointWrite([]))
  })
).pipe(Atom.setIdleTTL(0))
