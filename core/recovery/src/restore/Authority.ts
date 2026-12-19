/**
 * Remove restored grants that could have been revoked after the selected checkpoint.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations, operations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { suspendAccess } from "@envoyos/identity/access/index"
import type { Call } from "@envoyos/identity/Contract"
import { challenges, credentials, owner, recoveryCodes } from "@envoyos/identity/passkeys/Schema"
import { families, flows, vault } from "@envoyos/identity/Schema"
import { authorizations, bindings, connections, grants } from "@envoyos/integrations/Schema"
import { endpoints } from "@envoyos/integrations/webhooks/Schema"
import { clients, sessions } from "@envoyos/mcp/Schema"
import { challenges as emailChallenges, channels } from "@envoyos/notifications/Schema"
import { shares, shareSessions } from "@envoyos/sharing/Schema"
import { suspendShares } from "@envoyos/sharing/Shares"
import { machines } from "@envoyos/workflows/machines/Schema"
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { Effect } from "effect"

// Every vault service, and whether a restore suspends it. Credentials that act for the owner could have been
// revoked after the checkpoint. Stored owner data and the API clients that reauthorization needs stay usable.
const restoredServices = {
  agent: true,
  ai: true,
  approval: true,
  integrations: true,
  notifications: true,
  program: true,
  webhooks: true,
  "api-client": false,
  memory: false,
  sync: false,
  "tool-flow": false,
  "tool-input": false
} satisfies Record<string, boolean>

const suspendedServices = Object.entries(restoredServices).flatMap(([service, suspend]) => suspend ? [service] : [])

/**
 * Require fresh owner enrollment without replacing the principal that owns the restored data.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeRestoredAccess = Effect.fnUntraced(function*(call: Call) {
  const { tx, now } = call

  // Restored service credentials and staged enrollment tokens could have been revoked after this point.
  yield* tx.delete(operations)
  yield* tx.update(installations).set({
    credential: null,
    healthy: false,
    status: "failed",
    revision: sql`${installations.revision} + 1`
  }).where(inArray(installations.status, ["provisioning", "active", "disabled"]))

  yield* tx.delete(flows)
  yield* tx.delete(families)
  yield* tx.delete(challenges)
  yield* tx.delete(recoveryCodes)
  yield* tx.delete(credentials)

  // Only an unclaimed owner can request a new enrollment token from the local terminal.
  yield* tx.update(owner).set({
    bootstrap: sha256Base64Url(opaqueToken()),
    expiresAt: 0,
    setupMode: "recovery",
    username: null,
    passwordHash: null
  })

  yield* suspendAccess(call)
  yield* suspendShares(call)
  yield* tx.update(shares).set({ tokenDigest: null, passwordHash: null, indexPublic: false })
  yield* tx.delete(shareSessions)
  yield* tx.delete(emailChallenges)
  yield* tx.update(machines).set({ draining: true, heartbeat: null, advertised: 0 })
  yield* tx.update(clients).set({ revoked: true })
  yield* tx.update(sessions).set({ closed: true })

  yield* tx.update(channels).set({ disabled: now, code: null, expires: null }).where(isNull(channels.disabled))
  yield* tx.update(endpoints).set({ enabled: false, version: sql`${endpoints.version} + 1` }).where(
    eq(endpoints.enabled, true)
  )

  yield* tx.delete(authorizations)
  yield* tx.update(grants).set({ active: false }).where(eq(grants.active, true))
  yield* tx.update(bindings).set({ active: false, revision: sql`${bindings.revision} + 1` }).where(
    eq(bindings.active, true)
  )

  const eligible = tx.select({ id: vault.id }).from(vault).where(and(
    eq(vault.service, "integrations"),
    eq(vault.suspended, false)
  ))

  yield* tx.update(connections).set({
    state: "quarantined",
    revision: sql`${connections.revision} + 1`
  }).where(and(eq(connections.state, "active"), inArray(connections.credential, eligible)))

  yield* tx.update(connections).set({ state: "reauthorize" }).where(eq(connections.state, "active"))

  yield* tx.update(vault).set({ suspended: true }).where(or(
    inArray(vault.service, suspendedServices),
    eq(vault.purpose, "integration")
  ))
})
