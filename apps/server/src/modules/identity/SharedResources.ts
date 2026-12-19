/**
 * Reads the current content or version of a shared resource, so a grant is created, redeemed and used only while
 * its source still exists.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import type { Call } from "@envoyos/identity/Contract"
import type { ShareResource } from "@envoyos/protocol/Sharing"
import type { DocumentDescriptor } from "@envoyos/sdk/Sharing"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { alphaItems, betaItems } from "../fixtures/Schema.ts"
import { resourceVersion } from "../storage/Access.ts"
import { resolveDocument } from "./Documents.ts"

/**
 * Resolves documents through their installed app, files, drops and collections through storage, and text through
 * the fixture apps. An unknown resource resolves to `undefined`.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const sharedResource = (call: Call, installed: ReadonlyArray<Installation>) =>
  Effect.fnUntraced(function*(
    app: string,
    id: string,
    _actions: ReadonlyArray<string>,
    type: typeof ShareResource.Type,
    live: boolean,
    descriptor?: typeof DocumentDescriptor.Type
  ) {
    if (descriptor) return yield* resolveDocument(installed.find((item) => item.id === app), descriptor)
    if (type !== "text") return yield* resourceVersion(call.tx, app, id, type, call.now, live)

    const table = app === "alpha" ? alphaItems : app === "beta" ? betaItems : undefined
    if (!table || !call.apps.includes(app)) return undefined

    const [row] = yield* call.tx.select({ message: table.message }).from(table).where(eq(table.id, id)).for("share")

    return row?.message
  })
