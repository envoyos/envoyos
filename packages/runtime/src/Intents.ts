/**
 * Hand one of the owner's items to another app through Home: the app asks Core for an intent and sends the owner's
 * browser to the Home page where the owner picks the app that takes it.
 * @stability unstable
 * @since 0.0.1
 */
import { Intent, type IntentRequest } from "@envoyos/sdk/Intents"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Creates an intent for the signed-in owner and returns where to send the owner's browser. Needs the `intents.create`
 * capability. A subject with a `file` also needs `storage.objects.share` and one of this app's stored files. Fails
 * `AccessDenied` without the grant or for a guest, and `Missing` for a file this app does not hold. The intent expires
 * ten minutes after it was made.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const create = Effect.fn("Intents.create")(function*(request: typeof IntentRequest.Type) {
  const session = yield* InstalledSession
  const value = yield* session.invoke("intents.create", "intent", request)

  return yield* Schema.decodeUnknownEffect(Intent)(value)
})
