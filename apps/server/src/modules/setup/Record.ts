/**
 * What the setup remembers: skipped steps, whether it was closed, and the sealed values that wait for the apply.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { type HostProviders, ProviderChange } from "@envoyos/protocol/HostProviders"
import { SetupRecord, type StagedStep, stepProviders } from "@envoyos/protocol/Setup"
import { Forbidden, Missing, Unavailable } from "@envoyos/sdk/Errors"
import { readUncached } from "@envoyos/settings/Settings"
import { write } from "@envoyos/settings/Writes"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"

type Setup = typeof SetupRecord.Type
type Step = typeof StagedStep.Type

const key = "setup"
const change = Schema.fromJsonString(ProviderChange)

const current = Effect.gen(function*() {
  const { revision, value } = yield* readUncached("system", "", key)

  return { revision, record: yield* Schema.decodeUnknownEffect(SetupRecord)(value) }
})

/**
 * The stored setup record, or the empty one before the first change.
 *
 * @internal
 */
export const readRecord = Effect.map(current, ({ record }) => record)

/**
 * Changes the setup record in the caller's transaction and deletes the vault records it no longer names. Changes run
 * one after another, so two steps finishing at once both stay.
 *
 * @internal
 */
export const editRecord = Effect.fnUntraced(
  function*<E, R>(change: (record: Setup) => Effect.Effect<Setup, E, R>) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    if (actor?.kind !== "owner") return yield* new Forbidden()

    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"setup:" + actor.id},0))`)

    const { revision, record } = yield* current
    const next = yield* change(record)
    const dropped = record.staged.map((item) => item.credential).filter((id) =>
      !next.staged.some((item) => item.credential === id)
    )

    if (dropped.length) {
      yield* tx.delete(vault).where(
        and(eq(vault.owner, actor.id), eq(vault.service, "setup"), inArray(vault.id, dropped))
      )
    }
    if (next !== record) yield* write("system", "", key, { scope: "owner", revision, value: next })

    return next
  }
)

/**
 * Seals tested values for a step until the apply, replacing what the step had staged. `summary` is public.
 *
 * @internal
 */
export const stage = Effect.fnUntraced(
  function*(step: Step, values: typeof ProviderChange.Type, summary: string) {
    const credentials = yield* Credentials
    const at = yield* Clock.currentTimeMillis
    const text = yield* Schema.encodeEffect(change)(values)

    return yield* editRecord((record) =>
      Effect.gen(function*() {
        const credential = yield* credentials.store("setup", step, Redacted.make(text)).pipe(
          Effect.tapCause((cause) => Effect.logWarning("Setup values could not be sealed", cause)),
          Effect.mapError(() =>
            new Unavailable({ detail: "The server could not seal the values. Check its vault key." })
          )
        )

        return {
          ...record,
          skipped: record.skipped.filter((item) => item !== step),
          staged: [...record.staged.filter((item) => item.step !== step), { step, credential, summary, at }]
        }
      })
    )
  }
)

/**
 * Whether the host saved a setting for the step after its values were staged. The staged copy is then spent.
 *
 * @internal
 */
export const spent = (
  item: Setup["staged"][number],
  providers: typeof HostProviders.Type | undefined
) => {
  const provider = stepProviders[item.step]

  return providers?.[provider] === "managed" && (providers.credentials?.[provider]?.changedAt ?? 0) >= item.at
}

/**
 * Opens the staged values of the given steps for the apply.
 *
 * @internal
 */
export const openStaged = Effect.fnUntraced(function*(items: Setup["staged"]) {
  const credentials = yield* Credentials

  return yield* Effect.forEach(
    items,
    (item) =>
      credentials.use(item.credential, "setup", item.step, Effect.succeed).pipe(
        Effect.flatMap((sealed) => Schema.decodeUnknownEffect(change)(Redacted.value(sealed))),
        // The decode error would quote the values.
        Effect.catchTag("SchemaError", () => new Missing())
      )
  )
})
