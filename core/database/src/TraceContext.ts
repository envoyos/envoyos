/**
 * Preserve only opaque trace and span identifiers across durable handoffs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Tracer } from "effect"

/**
 * Captures the submitting span in a transaction. Migrations and CLI work may have no parent.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submissionTrace = Effect.currentSpan.pipe(
  Effect.option,
  Effect.map(Option.match({
    onNone: () => null,
    onSome: (span) => span.traceId + ":" + span.spanId
  }))
)

/**
 * Resume the submitting trace. Never make a background job a child of the scheduler poll.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const attemptSpan = (
  name: string,
  origin: string | null,
  app: string,
  generation: number,
  references: { runId?: string; eventId?: string } = {}
) => {
  const [traceId, spanId] = (origin ?? "").split(":")
  const valid = origin && /^(?!0{32}:)[a-f0-9]{32}:(?!0{16}$)[a-f0-9]{16}$/.test(origin)

  return Effect.withSpan(name, {
    ...valid ? { parent: Tracer.externalSpan({ traceId, spanId }) } : { root: true },
    kind: "consumer",
    attributes: { app, generation, ...references }
  })
}
