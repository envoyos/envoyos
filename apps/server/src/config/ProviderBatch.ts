/**
 * Tests several provider settings one after another and seals those that pass as one revision. The host then restarts
 * the server once.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type BatchOutcome,
  configurationPlan,
  type ConfigurationRequest,
  type ProviderChange,
  providerLabels,
  type ProviderResult
} from "@envoyos/protocol/HostProviders"
import { Effect, Redacted, Schema } from "effect"

import { guardStorage, prepareProvider, sealRevision } from "./ProviderChanges.ts"
import { ProviderCheckError } from "./ProviderCheckError.ts"
import { readOverlay } from "./ProviderOverlay.ts"

type Provider = typeof ProviderChange.Type["provider"]
type Reason = NonNullable<typeof ProviderResult.Type["reason"]>

const refused: Record<Provider, string> = {
  r2: "The storage service refused the key or the test file. Check the key's access to this bucket.",
  backup: "The storage service refused the key or the test file. Check the key's access to this bucket.",
  telegram: "Telegram refused the bot token. Copy it again from BotFather.",
  axiom: "Axiom refused the token or the test event. Check that the token can ingest and query all three datasets."
}

/**
 * The public reason and the sentence the owner reads for a failed provider test. It never quotes an input.
 * @internal
 */
export const describeFailure = (
  provider: Provider,
  reason: ProviderCheckError["reason"]
): { readonly reason: Reason; readonly message: string } => {
  switch (reason) {
    case "Stale":
    case "Invalid":
    case "Destination":
      return { reason: "Invalid", message: "A field is missing or malformed. Check the values and try again." }
    case "Bucket":
      return {
        reason: "Bucket",
        message: "Files and backups need two different buckets, and a bucket in use cannot be replaced here."
      }
    case "Conflict":
      return {
        reason: "Conflict",
        message: provider === "r2"
          ? "Stored files or the deployment environment still use the current storage. Move the files first."
          : "The deployment environment sets this value. Change it there first."
      }
    case "Unreachable":
      return { reason: "Unreachable", message: providerLabels[provider] + " did not answer in time. Try again." }
    case "Rejected":
      return { reason: "Rejected", message: refused[provider] }
  }
}

/**
 * Tests every change of a batch in order, each on top of those that passed before it, and seals the result. A provider
 * that fails keeps its current setting and appears in `results` with its reason.
 * @internal
 */
export const changeProviders = Effect.fnUntraced(function*(request: typeof ConfigurationRequest.Type) {
  const { edit, operation } = request
  const { previous: _previous, ...current } = Redacted.value(yield* readOverlay)
  const { revision } = current.status
  if (edit.action !== "batch" || !request.approveRestart) return yield* new ProviderCheckError({ reason: "Invalid" })
  if (edit.revision !== revision) return yield* new ProviderCheckError({ reason: "Stale" })

  const results: Array<typeof ProviderResult.Type> = []
  const applied: Array<typeof ProviderChange.Type> = []
  let next = current

  for (const change of edit.changes) {
    const single = { ...change, action: "provider", mode: "apply", revision } as const
    const attempt = yield* Effect.gen(function*() {
      if (!configurationPlan(current.status, single)) return yield* new ProviderCheckError({ reason: "Invalid" })

      const prepared = yield* prepareProvider(single, next)
      if (change.provider === "r2") {
        yield* guardStorage(current, prepared).pipe(
          Effect.mapError(() => new ProviderCheckError({ reason: "Conflict" }))
        )
      }

      return prepared
    }).pipe(Effect.result)

    const { provider } = change
    if (attempt._tag === "Success") {
      // Every change in the batch belongs to one revision, so the next test still sees the current number.
      next = { ...attempt.success, status: { ...attempt.success.status, revision } }
      applied.push(change)
      results.push({ provider, status: "applied", message: providerLabels[provider] + " is ready." })
      continue
    }

    const reason = Schema.is(ProviderCheckError)(attempt.failure) ? attempt.failure.reason : "Unreachable"
    results.push({ provider, status: "failed", ...describeFailure(provider, reason) })
  }

  const plan = applied.length ? configurationPlan(current.status, { ...edit, changes: applied }) : undefined
  const file = plan
    ? yield* sealRevision(current, next, plan, applied.map((change) => change.provider), operation)
    : null

  return { results, file } satisfies typeof BatchOutcome.Type
})
