/**
 * Optimistic setting writes and resets, checked against the caller's revision.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden } from "@envoyos/sdk/Errors"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { scopes } from "./Definitions.ts"
import { overrides, revisions } from "./Schema.ts"
import { head, load, reference, SettingsError, subject, target } from "./Settings.ts"

type Change = { readonly scope: string; readonly revision: number }

const mutate = Effect.fnUntraced(
  function*(
    app: string,
    device: string,
    key: string,
    input: Change | Change & { readonly value: unknown }
  ) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { traceId } = yield* RequestContext

    const user = yield* subject(app, device, key)
    const { definition, id } = user
    const { scope, revision } = input

    if (
      !Schema.is(scopes)(scope) || !definition.scopes.includes(scope) || !Number.isSafeInteger(revision) || revision < 0
    ) return yield* new SettingsError({ reason: "Invalid" })
    if ((app === "system") !== (scope === "owner")) return yield* new Forbidden()
    if (scope === "device" && !device) return yield* new SettingsError({ reason: "Invalid" })

    const setting = { owner: id, key, scope, target: target(user, scope) }
    const next = revision + 1
    const [changed] = revision === 0
      ? yield* tx.insert(revisions).values({ owner: id, key, revision: next }).onConflictDoNothing().returning()
      : yield* tx.update(revisions).set({ revision: next }).where(and(head(user), eq(revisions.revision, revision)))
        .returning()
    if (!changed) return yield* new SettingsError({ reason: "Conflict" })

    if ("value" in input) {
      const value = yield* Schema.decodeUnknownEffect(definition.schema)(input.value).pipe(
        Effect.catch(() => new SettingsError({ reason: "Invalid" }))
      )
      if (definition.kind === "credential") yield* reference(user, value)

      const stored = { value, version: definition.version, revision: next }
      yield* tx.insert(overrides).values({ ...setting, ...stored }).onConflictDoUpdate({
        target: [overrides.owner, overrides.key, overrides.scope, overrides.target],
        set: stored
      })
    } else {
      yield* tx.delete(overrides).where(
        and(
          eq(overrides.owner, id),
          eq(overrides.key, key),
          eq(overrides.scope, scope),
          eq(overrides.target, setting.target)
        )
      )
    }

    yield* audit("value" in input ? "setting.write" : "setting.reset", [app, key, scope, next].join("/"))
    if (actor?.kind === "owner") {
      yield* publish(tx, { app, name: "settings.updated", id: key, revision: next, trace: traceId }).pipe(
        Effect.catchTag("EventError", () => new SettingsError({ reason: "Invalid" }))
      )
    }
    return yield* load(user)
  }
)

/**
 * Validates and audits an override if the caller's revision is still current.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const write = (
  app: string,
  device: string,
  key: string,
  input: Change & { readonly value: unknown }
) => mutate(app, device, key, { scope: input.scope, revision: input.revision, value: input.value })

/**
 * Removes one override and returns the effective value at the new revision.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reset = (app: string, device: string, key: string, input: Change) =>
  mutate(app, device, key, { scope: input.scope, revision: input.revision })
