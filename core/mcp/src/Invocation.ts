/**
 * Redacted audit records for native and workspace MCP calls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import { RunId } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Clock, Effect, Predicate, Schema } from "effect"
import { McpSchema } from "effect/ai"

import type { Current } from "./Access.ts"
import { invocations } from "./Schema.ts"

/**
 * Hide grant and database details from the remote caller.
 *
 * @category errors
 * @stability unstable
 * @since 0.0.1
 */
export function unavailable() {
  return new McpSchema.InvalidParams({ message: "Operation unavailable" })
}

/**
 * An installed tool's run ended without output. `message` is the job's own sanitized reason, or a fixed one for a
 * timeout, a cancellation or a failure without a reason.
 *
 * @category errors
 * @stability unstable
 * @since 0.0.1
 */
export class ToolFailed extends Schema.TaggedError<ToolFailed>()("ToolFailed", { message: Schema.String }) {}

/**
 * An installed tool's run outlasts this request. `approve` links the owner's decision in Console and is null once the
 * owner approved. The client collects the result of `run` with `workspace.resume`.
 *
 * @category errors
 * @stability unstable
 * @since 0.0.1
 */
export class ApprovalPending extends Schema.TaggedError<ApprovalPending>()("ApprovalPending", {
  run: RunId,
  approve: Schema.NullOr(Schema.String)
}) {}

const reasonOf = (error: object) => "reason" in error ? String(error.reason) : undefined

const retryAfterOf = (error: object) =>
  "retryAfter" in error && typeof error.retryAfter === "number" ? error.retryAfter : 60

// Fixed text for failures a model can act on. Grant and lookup refusals stay generic, so probing reveals nothing.
const actionable = (error: unknown): { readonly tag: string; readonly text: string } | undefined => {
  if (!Predicate.hasProperty(error, "_tag")) return
  if (error instanceof ToolFailed) return { tag: "ToolFailed", text: error.message }
  if (error instanceof ApprovalPending) {
    return {
      tag: "ApprovalPending",
      text: (error.approve
        ? "The owner has not approved this call yet. They can approve it at " + error.approve + " within an hour."
        : "The owner approved this call and it is still running.") +
        " To get its result, call workspace.resume with {\"receipt\":\"" + error.run + "\"}. Do not repeat this call."
    }
  }

  const reason = reasonOf(error)
  const provider = error._tag === "IntegrationError" || error._tag === "ProviderError"

  switch (error._tag) {
    case "Invalid":
      return {
        tag: "Invalid",
        text: "field" in error && typeof error.field === "string"
          ? "Invalid input: " + error.field + "."
          : "Invalid input."
      }
    case "SchemaError":
      return { tag: "Invalid", text: "Invalid input." }
    case "JobError":
      return reason === "Invalid"
        ? { tag: "Invalid", text: "Invalid input. Check the fields against the tool's input schema." }
        : undefined
    case "TimeoutError":
      return { tag: "TimedOut", text: "The tool run timed out." }
    case "PayloadTooLarge":
      return { tag: "PayloadTooLarge", text: "Result exceeds 256 KiB. Request a smaller page." }
    case "Reauthorize":
      return { tag: "Reauthorize", text: "The owner must reconnect this account." }
    case "Conflict":
      return reason === "KeyReused"
        ? { tag: "Conflict", text: "This key was used for a different request. Retry with a new key." }
        : undefined
  }

  if (!provider) return

  switch (reason) {
    case "Limited":
      return { tag: "Limited", text: "Rate limited. Retry after " + retryAfterOf(error) + " seconds." }
    case "Reauthorize":
    case "UnsupportedScope":
      return { tag: "Reauthorize", text: "The owner must reconnect this account." }
    case "Invalid":
      return { tag: "Invalid", text: "Invalid input." }
    case "Conflict":
      return { tag: "Conflict", text: "The request conflicts with another one. Retry with a new key." }
    case "Temporary":
    case "Unavailable":
      return { tag: "Unavailable", text: "The provider is unavailable. Try again later." }
  }
}

/**
 * Turns a tool call failure into a tool error result with fixed text the model can act on: a job's sanitized reason,
 * a rate limit with its delay, a reconnect request, an invalid field name or an oversized result. Anything else, such
 * as a grant refusal or an infrastructure failure, stays the opaque {@link unavailable} error.
 *
 * @category errors
 * @stability unstable
 * @since 0.0.1
 */
export const toolFailure = (error: unknown): Effect.Effect<McpSchema.CallToolResult, McpSchema.InvalidParams> => {
  const failure = actionable(error)
  if (!failure) return Effect.fail(unavailable())

  return Effect.succeed(
    new McpSchema.CallToolResult({
      isError: true,
      content: [McpSchema.TextContent.make({ text: failure.text })],
      _meta: { [McpSchema.TOOL_ERROR_META_KEY]: { kind: "failure", tag: failure.tag } }
    })
  )
}

const refusals: ReadonlySet<string> = new Set(["Denied", "Missing", "Invalid", "IdentityChanged", "UnsupportedScope"])

const refusedTags: ReadonlySet<string> = new Set([
  "Unauthorized",
  "Forbidden",
  "FreshSignInRequired",
  "Missing",
  "Invalid",
  "SchemaError"
])

// Grant and input refusals are denials. Provider, limit and infrastructure errors are failures.
const refused = (error: unknown) => {
  if (typeof error !== "object" || error === null || !("_tag" in error)) return false
  if (refusedTags.has(String(error._tag))) return true

  return error._tag === "IntegrationError" && "reason" in error && refusals.has(String(error.reason))
}

/**
 * What an audited operation reports about itself. `settle` names the outcome that is recorded when the operation ends.
 * `hold` records at once that the call waits for the owner's decision on a run, so the result can still be collected
 * after this request is gone.
 *
 * @internal
 */
export interface Audit {
  readonly settle: (state: string) => void
  readonly hold: (run: RunId) => Effect.Effect<void, McpSchema.InvalidParams>
}

/**
 * Record only registered names and binding IDs. Keep arguments and results out of the audit.
 *
 * The operation calls `settle` once a receipt or job outcome exists, so a later failure, such as a revocation
 * before the result is released, cannot relabel a committed side effect. Without a settled outcome, a grant or
 * input refusal records `denied` and any other failure records `failed`.
 *
 * @category operations
 * @stability unstable
 * @since 0.0.1
 */
export function auditInvocation<A, E, R>(
  db: Database["Service"],
  client: Current["Service"],
  entry: Pick<typeof invocations.$inferInsert, "operation" | "binding">,
  operation: (audit: Audit) => Effect.Effect<A, E, R>,
  outcome: (value: A) => string
) {
  return Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
    const [audit] = yield* db.insert(invocations).values({
      client: client.id,
      trace: client.principal.trace,
      operation: entry.operation,
      binding: entry.binding,
      started: yield* Clock.currentTimeMillis,
      state: "started"
    }).returning({ id: invocations.id }).pipe(Effect.mapError(unavailable))

    let settled: string | undefined

    const complete = (state: string) =>
      db.update(invocations).set({ state }).where(eq(invocations.id, audit.id)).pipe(Effect.mapError(unavailable))

    const hold = (run: RunId) => {
      settled = "pending"

      return Effect.asVoid(
        db.update(invocations).set({ run, state: "pending" }).where(eq(invocations.id, audit.id)).pipe(
          Effect.mapError(unavailable)
        )
      )
    }

    const settle = (state: string) => {
      settled = state
    }

    const result = yield* restore(operation({ settle, hold })).pipe(
      Effect.onInterrupt(() =>
        complete(settled ?? "cancelled").pipe(
          Effect.catchCause((cause) => Effect.logWarning("Could not record the cancelled invocation", cause))
        )
      ),
      Effect.tapError((error) => complete(settled ?? (refused(error) ? "denied" : "failed")))
    )

    yield* complete(outcome(result))

    return result
  }))
}
