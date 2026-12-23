/**
 * The owner's changes to a link between apps, with the queued runs a withdrawn link leaves behind.
 * @stability unstable
 * @since 0.0.1
 */
import type { LinkChange } from "@envoyos/api/Installations"
import { confirm, revoke, setMode } from "@envoyos/applications/Links"
import { CurrentTransaction } from "@envoyos/database/Database"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { withdrawLinked } from "@envoyos/workflows/Installed"
import { Effect } from "effect"

/**
 * Confirms, revokes or switches the mode of `link` on `installation`. Revoking it withdraws every run it queued that
 * has not started, and switching it to `ask` or `paused` withdraws those that would run without asking, so none of
 * them runs on the access the owner withdrew.
 * @internal
 */
export const changeLink = Effect.fnUntraced(function*(
  installation: InstallationId,
  link: string,
  change: typeof LinkChange.Type
) {
  if (change.action === "confirm") return yield* confirm(installation, link, change.revision)

  const tx = yield* CurrentTransaction
  if (change.action === "mode") {
    const changed = yield* setMode(installation, link, change.mode, change.revision)
    if (change.mode !== "allow") yield* withdrawLinked(tx, link, false, "link")
    return changed
  }

  const revoked = yield* revoke(installation, link, change.revision)
  yield* withdrawLinked(tx, link, true, "link")
  return revoked
})
