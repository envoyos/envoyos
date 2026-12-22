/**
 * Installation-bound account requests. Only a fresh owner can consume one.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import type { bind } from "@envoyos/protocol/Integrations"
import { InstallationId, Uuid } from "@envoyos/sdk/Identifiers"
import { and, eq, gt } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { fresh, type Principal, reject } from "./Authority.ts"
import { registered } from "./providers/Operations.ts"
import { setups } from "./Schema.ts"

const uuid = Schema.is(Uuid)
const installationId = Schema.is(InstallationId)

const installation = Effect.fnUntraced(function*(tx: Transaction, principal: Principal, app: string) {
  if (!installationId(app) || !principal.apps.includes(app)) return yield* reject("Denied")

  const [row] = yield* tx.select().from(installations).where(eq(installations.id, app)).for("share")
  if (
    !row?.healthy || row.status !== "active" || !row.credential || !row.grants.includes("connections.execute") ||
    !row.grants.includes("connections.list")
  ) return yield* reject("Denied")

  return row
})

/**
 * Creates or reads an installation's request to connect an account to a manifest slot and returns the Console link for
 * the owner. A request expires after 15 minutes and is stale once the installation moves to another revision.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const requestSetup = Effect.fn("Setup.request")(
  function*(principal: Principal, app: string, request: { setup: string } | { status: string }, revision?: number) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const { origins } = yield* installationConfig.pipe(Effect.mapError(() => reject("Unavailable")))

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const row = yield* installation(tx, principal, app)
      if (revision !== undefined && row.revision !== revision) return yield* reject("Denied")

      const find = (slot: string) => row.release.manifest.connections?.find((item) => item.slot === slot)
      const read = Effect.gen(function*() {
        if ("status" in request) {
          if (!uuid(request.status)) return yield* reject("Invalid")
          const [old] = yield* tx.select().from(setups).where(
            and(eq(setups.owner, principal.owner), eq(setups.app, app), eq(setups.id, request.status))
          )
          if (!old) return yield* reject("Missing")
          return old
        }
        const requirement = find(request.setup)
        if (
          !requirement || [...requirement.operations, ...requirement.optionalOperations ?? []].some((name) => {
            if (requirement.provider === "openapi") return requirement.kind !== "server" || !name.startsWith("openapi.")
            const item = registered.get(name)
            return item?.provider !== requirement.provider || item.target !== requirement.kind
          })
        ) return yield* reject("UnsupportedScope")

        const [pending] = yield* tx.select().from(setups).where(
          and(
            eq(setups.app, app),
            eq(setups.owner, principal.owner),
            eq(setups.revision, row.revision),
            eq(setups.slot, request.setup),
            eq(setups.state, "pending"),
            gt(setups.expires, now)
          )
        )
        if (pending) return pending

        const [created] = yield* tx.insert(setups).values({
          owner: principal.owner,
          app,
          slot: request.setup,
          revision: row.revision,
          expires: now + 900000
        }).returning()
        return created
      })
      const ticket = yield* read
      const state: typeof ticket.state | "expired" | "stale" = ticket.revision !== row.revision
        ? "stale"
        : ticket.state === "pending" && ticket.expires <= now
        ? "expired"
        : ticket.state
      return {
        slot: ticket.slot,
        id: ticket.id,
        state,
        expires: ticket.expires,
        url: origins.console + "/applications/" + row.slug + "#setup=" + ticket.id
      }
    }))
  }
)

/**
 * Denies a pending setup request. Only a freshly verified owner can deny one.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const denySetup = Effect.fn("Setup.deny")(function*(principal: Principal, id: string) {
  yield* fresh(principal)
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.update(setups).set({ state: "denied" }).where(
      and(eq(setups.id, id), eq(setups.owner, principal.owner), eq(setups.state, "pending"))
    ).returning()
    if (!row) return yield* reject("Conflict")
    return { id }
  }))
})

/**
 * Checks a binding against its installation's manifest slot and approves the setup request it names. Returns the
 * installation revision, or null for a binding without an installation.
 *
 * @internal
 */
export const authorizeSlot = Effect.fnUntraced(
  function*(tx: Transaction, principal: Principal, input: typeof bind.Type, provider: string) {
    if (!uuid(input.app)) {
      if (input.setup) return yield* reject("Denied")
      return null
    }
    const row = yield* installation(tx, principal, input.app)
    const requirement = row.release.manifest.connections?.find((item) =>
      input.slot === item.slot || item.multiple && input.slot === item.slot + "." + input.connection
    )
    if (
      !requirement || requirement.provider !== provider || requirement.kind !== input.kind ||
      requirement.operations.some((name) => !input.operations.includes(name)) ||
      input.operations.some((name) =>
        !requirement.operations.includes(name) && !requirement.optionalOperations?.includes(name)
      )
    ) return yield* reject("Denied")

    if (input.setup) {
      const [ticket] = yield* tx.update(setups).set({ state: "approved" }).where(
        and(
          eq(setups.id, input.setup),
          eq(setups.owner, principal.owner),
          eq(setups.app, input.app),
          eq(setups.revision, row.revision),
          eq(setups.slot, requirement.slot),
          eq(setups.state, "pending"),
          gt(setups.expires, yield* Clock.currentTimeMillis)
        )
      ).returning()
      if (!ticket) return yield* reject("Conflict")
    }
    return row.revision
  }
)
