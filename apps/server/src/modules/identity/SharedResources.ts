/**
 * Reads the current content or version of a shared resource, so a grant is created, redeemed and used only while
 * its source still exists.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { CurrentTransaction } from "@envoyos/database/Database"
import { RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import type { ShareResource } from "@envoyos/protocol/Sharing"
import type { DocumentDescriptor } from "@envoyos/sdk/Sharing"
import { Effect } from "effect"
import { HttpClient } from "effect/http"

import { resourceVersion } from "../storage/Access.ts"
import { resolveDocument } from "./Documents.ts"
import { ShareSources } from "./ShareSources.ts"

/**
 * Resolves documents through their installed app, files, drops and collections through storage, and text through
 * the app's registered text source. An unknown resource resolves to `undefined`.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sharedResource = Effect.fnUntraced(function*(installed: ReadonlyArray<Installation>) {
  const tx = yield* CurrentTransaction
  const { now, apps } = yield* RequestContext

  // The core `Resolve` contract carries no services, so the runtime's client and vault travel with the resolver.
  const client = yield* HttpClient.HttpClient
  const credentials = yield* Credentials

  return Effect.fnUntraced(function*(
    app: string,
    id: string,
    _actions: ReadonlyArray<string>,
    type: typeof ShareResource.Type,
    live: boolean,
    descriptor?: typeof DocumentDescriptor.Type
  ) {
    if (descriptor) {
      return yield* resolveDocument(installed.find((item) => item.id === app), descriptor).pipe(
        Effect.provideService(HttpClient.HttpClient, client),
        Effect.provideService(Credentials, credentials)
      )
    }
    if (type !== "text") return yield* resourceVersion(tx, app, id, type, now, live)

    const source = (yield* ShareSources).get(app)
    if (!source || !apps.includes(app)) return undefined

    return yield* source(id).pipe(Effect.provideService(CurrentTransaction, tx))
  })
})
