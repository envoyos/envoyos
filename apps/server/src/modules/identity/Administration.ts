/**
 * Owner controls for sessions, credentials and publication grants.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { uuid } from "@envoyos/api/Contract"
import { audit, type Call, denied } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { events, families, vault } from "@envoyos/identity/Schema"
import { familyCookie } from "@envoyos/identity/Sessions"
import { shares, shareUploads } from "@envoyos/sharing/Schema"
import { and, desc, eq, gt } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpServerResponse } from "effect/http"

import { cookie } from "./BrowserSession.ts"

const target = Schema.Struct({ id: uuid })
const credential = Schema.Struct({ id: Schema.NonEmptyString })

/**
 * Runs an administrative operation after checking the current owner session.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const administration = Effect.fnUntraced(
  function*(call: Call, session: string | undefined, op: string, input: unknown) {
    const { actor, tx } = call
    if (!actor || !session) return yield* denied
    if (op === "logout") {
      yield* tx.delete(families).where(eq(families.id, session))
      yield* audit(call, op, session)
      return HttpServerResponse.jsonUnsafe({ ok: true }).pipe(cookie(familyCookie, "", "0 seconds"))
    }
    if (actor.kind !== "owner") return yield* denied

    switch (op) {
      case "sessions":
        return HttpServerResponse.jsonUnsafe(
          yield* tx.select({
            id: families.id,
            subject: families.subject,
            verified: families.verified,
            expires: families.expires
          }).from(families).where(gt(families.expires, call.now))
        )
      case "audit":
        return HttpServerResponse.jsonUnsafe(yield* tx.select().from(events).orderBy(desc(events.at)).limit(100))
      case "passkeys":
        return HttpServerResponse.jsonUnsafe(
          yield* tx.select({ id: credentials.id }).from(credentials).where(eq(credentials.subject, actor.id))
        )
      case "vault":
        return HttpServerResponse.jsonUnsafe(
          yield* tx.select({
            id: vault.id,
            service: vault.service,
            purpose: vault.purpose,
            suspended: vault.suspended,
            version: vault.version
          }).from(vault).where(eq(vault.owner, actor.id))
        )
      case "shares":
        return HttpServerResponse.jsonUnsafe(
          yield* tx.select({
            id: shares.id,
            app: shares.app,
            resourceId: shares.resourceId,
            resourceType: shares.resourceType,
            indexPublic: shares.indexPublic,
            maxFiles: shares.maxFiles,
            maxBytes: shares.maxBytes,
            audience: shares.audience,
            guestId: shares.guestId,
            actions: shares.actions,
            uses: shares.uses,
            expiresAt: shares.expiresAt,
            revokedAt: shares.revokedAt
          }).from(shares)
        )
      case "uploads":
        if (!Schema.is(target)(input)) return yield* denied
        return HttpServerResponse.jsonUnsafe(
          yield* tx.select().from(shareUploads).where(eq(shareUploads.shareId, input.id))
        )
    }
    if (!actor.fresh) return yield* denied
    if (op === "passkey-remove") {
      if (!Schema.is(credential)(input)) return yield* denied
      yield* tx.select().from(owner).for("update")
      const enrolled = yield* tx.select({ id: credentials.id }).from(credentials).where(
        eq(credentials.subject, actor.id)
      )
      if (enrolled.length < 2 || !enrolled.some((row) => row.id === input.id)) return yield* denied
      yield* tx.delete(credentials).where(eq(credentials.id, input.id))
      yield* tx.delete(families).where(eq(families.subject, actor.id))
      yield* audit(call, op, actor.id)
      return HttpServerResponse.jsonUnsafe({ ok: true }).pipe(cookie(familyCookie, "", "0 seconds"))
    }
    if (op === "vault-rotate") {
      const service = yield* Credentials.pipe(Effect.provide(Credentials.layer))
      return HttpServerResponse.jsonUnsafe(yield* service.rotate(call))
    }

    if (!Schema.is(target)(input)) return yield* denied
    if (op === "terminate") {
      yield* tx.delete(families).where(eq(families.id, input.id))
      yield* audit(call, op, input.id)
      const response = HttpServerResponse.jsonUnsafe({ ok: true })
      return session === input.id ? response.pipe(cookie(familyCookie, "", "0 seconds")) : response
    }
    if (op !== "vault-resume") return yield* denied
    const [row] = yield* tx.update(vault).set({ suspended: false }).where(
      and(eq(vault.id, input.id), eq(vault.owner, actor.id), eq(vault.suspended, true))
    ).returning({ id: vault.id })
    if (!row) return yield* denied
    yield* audit(call, "credential.resume", row.id)
    return HttpServerResponse.jsonUnsafe(row)
  }
)
