/**
 * Discovery of provider-owned targets a connection can bind.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Effect } from "effect"

import { credential, owned } from "../Access.ts"
import { type Principal, reject } from "../Authority.ts"
import { allowedOperations } from "../Policy.ts"
import { discover } from "../providers/Operations.ts"
import { connections, targets } from "../Schema.ts"

/**
 * Refreshes one page of provider-owned target IDs. Bindings require the same account revision.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discoverTargets = Effect.fn("Accounts.discover")(
  function*(principal: Principal, id: string, kind: string, cursor?: string) {
    const db = yield* Database
    const access = yield* credential(principal, id)
    const page = yield* discover(
      access.account.provider,
      { ...access, oauth: access.account.expires !== null },
      kind,
      cursor
    )
    const items = page.targets.map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.label,
      appAuthorized: "appAuthorized" in item && item.appAuthorized === true
    }))

    yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(connections).where(owned(principal.owner, id)).for("share")

      if (!row) return yield* reject("Missing")
      if (row.state !== "active" || row.revision !== access.account.revision) return yield* reject("Conflict")

      for (const item of items) {
        const metadata = {
          label: item.label,
          revision: row.revision,
          appAuthorized: item.appAuthorized
        }

        yield* tx.insert(targets).values({
          connection: id,
          kind: item.kind,
          target: item.id,
          ...metadata
        })
          .onConflictDoUpdate({
            target: [targets.connection, targets.kind, targets.target],
            set: metadata
          })
      }
    }))

    return {
      next: page.next,
      targets: items.map(({ appAuthorized, ...item }) => ({
        ...item,
        ...((access.account.provider === "google" || access.account.provider === "openapi") && {
          allowedOperations: allowedOperations(access.account, item.kind, appAuthorized)
        })
      }))
    }
  }
)
