/**
 * Authorization at submission, dispatch and resumption.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { guests, invitations } from "@envoyos/identity/access/Schema"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { vault } from "@envoyos/identity/Schema"
import { resolve } from "@envoyos/integrations/Bindings"
import { bindings, grants } from "@envoyos/integrations/Schema"
import type { Principal } from "@envoyos/protocol/Identity"
import { type BindingId, GuestId, ObjectId } from "@envoyos/sdk/Identifiers"
import { overrides, revisions } from "@envoyos/settings/Schema"
import { lookup } from "@envoyos/storage/Objects"
import { and, desc, eq, gt } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { invalid, JobError } from "./Jobs.ts"
import type { Run } from "./Schema.ts"

/**
 * Finds the current confirmed invitation and optionally pins the original grant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const guestGrant = Effect.fnUntraced(function*(tx: Transaction, app: string, principal: string, grant?: string) {
  // A guest ID is a UUID. `system` or any other principal has no invitation.
  if (!Schema.is(GuestId)(principal)) return yield* new JobError({ reason: "Denied" })

  const now = yield* Clock.currentTimeMillis
  const [row] = yield* tx.select({ id: invitations.id }).from(invitations).innerJoin(
    guests,
    eq(guests.id, invitations.guestId)
  )
    .where(
      and(
        eq(invitations.app, app),
        eq(guests.id, principal),
        eq(guests.disabled, false),
        eq(invitations.confirmed, true),
        eq(invitations.revoked, false),
        gt(invitations.expires, now),
        grant ? eq(invitations.id, grant) : undefined
      )
    )
    .orderBy(desc(invitations.expires), invitations.id).limit(1).for("share")

  if (!row) return yield* new JobError({ reason: "Denied" })

  return row.id
})

/**
 * Checks the selected app credential without loading secret material. Returns its revision and whether the ID named a
 * slot binding or a vault credential chosen through the application setting.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const bindingRevision = Effect.fnUntraced(
  function*(tx: Transaction, app: string, principal: Principal, id: BindingId) {
    // Bindings and credentials belong to the owner, so any other principal is denied.
    const submitter = yield* ownerOf(tx, principal)
    if (!submitter) return yield* new JobError({ reason: "Denied" })

    const [slot] = yield* tx.select({ revision: bindings.revision, operation: grants.operation }).from(bindings)
      .leftJoin(grants, and(eq(grants.binding, bindings.id), eq(grants.active, true), eq(grants.principal, submitter)))
      .where(eq(bindings.id, id)).limit(1)

    if (slot) {
      if (!slot.operation) return yield* new JobError({ reason: "Denied" })

      const actor = { owner: submitter, apps: [app], fresh: false, trace: "workflow" }

      yield* resolve(tx, actor, app, id, slot.revision, slot.operation).pipe(
        Effect.catchTag("IntegrationError", () => Effect.fail(new JobError({ reason: "Denied" })))
      )

      return { revision: slot.revision, source: "binding" as const }
    }

    const [ref] = yield* tx.select({ value: overrides.value, revision: revisions.revision }).from(overrides)
      .innerJoin(revisions, and(eq(revisions.owner, overrides.owner), eq(revisions.key, overrides.key)))
      .where(
        and(
          eq(overrides.owner, submitter),
          eq(overrides.key, "integration.credential"),
          eq(overrides.scope, "application"),
          eq(overrides.target, app)
        )
      ).for("share")

    if (ref?.value !== id) return yield* new JobError({ reason: "Denied" })

    const [credential] = yield* tx.select({ id: vault.id }).from(vault).where(
      and(
        eq(vault.id, id),
        eq(vault.owner, submitter),
        eq(vault.service, app),
        eq(vault.purpose, "integration"),
        eq(vault.suspended, false)
      )
    ).for("share")

    if (!credential) return yield* new JobError({ reason: "Denied" })

    return { revision: ref.revision, source: "credential" as const }
  }
)

type Scope = Pick<
  Run,
  "app" | "job" | "principal" | "grant" | "binding" | "credential" | "bindingRevision" | "target" | "environment"
>

/**
 * Rechecks the original submitter, environment, binding and resource inside the transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const authorize = Effect.fnUntraced(function*(tx: Transaction, run: Scope) {
  if (run.environment === "demo") {
    if (!run.grant || run.job !== "demo.echo") return yield* new JobError({ reason: "Denied" })

    yield* guestGrant(tx, run.app, run.principal, run.grant)
    return
  }

  if (run.principal === "system") {
    if (run.job !== "search.repair" || run.app !== "system") return yield* new JobError({ reason: "Denied" })
    return
  }

  const actor = yield* ownerOf(tx, run.principal)
  if (!actor) return yield* new JobError({ reason: "Denied" })

  const selected = run.binding ?? run.credential
  // A deleted binding or credential clears its column, but the pinned revision still records that the run needs it.
  if (!selected && run.bindingRevision !== null) return yield* new JobError({ reason: "Denied" })
  if (selected && (yield* bindingRevision(tx, run.app, actor, selected)).revision !== run.bindingRevision) {
    return yield* new JobError({ reason: "Denied" })
  }

  if (run.job === "image.checksum") {
    if (!Schema.is(ObjectId)(run.target)) return yield* invalid

    const now = yield* Clock.currentTimeMillis
    const file = yield* lookup(tx, { owner: actor, app: run.app }, run.target, now)

    if (!file) return yield* new JobError({ reason: "Missing" })
    if (!file.mediaType.startsWith("image/")) return yield* invalid
  }
})
