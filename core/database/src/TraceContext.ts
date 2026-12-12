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
 * A resumed attempt starts its own trace with a link back to the original operation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const attemptSpan = (name: string, origin: string | null, app: string, generation: number) => {
  const [traceId, spanId] = (origin ?? "").split(":")
  const valid = /^[a-f0-9]{32}$/.test(traceId) && /^[a-f0-9]{16}$/.test(spanId)

  return Effect.withSpan(name, {
    root: true,
    kind: "consumer",
    attributes: { app, generation },
    links: valid ? [{ span: Tracer.externalSpan({ traceId, spanId }), attributes: {} }] : []
  })
}
