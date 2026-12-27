/**
 * How long one MCP request waits for the owner, and the progress it reports meanwhile.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Context, type Duration, Effect } from "effect"
import { McpSchema, type McpServer } from "effect/ai"

/**
 * The limits of one waiting request. Without progress notifications the response stays silent, and Core closes a
 * connection that is silent for 30 seconds, so `silent` ends before that. With them the request lasts for `reporting`
 * and says that it is still waiting `every` so often.
 *
 * @internal
 */
export const OwnerWait = Context.Reference<{
  readonly silent: Duration.Input
  readonly reporting: Duration.Input
  readonly every: Duration.Input
}>("@envoyos/mcp/OwnerWait", {
  defaultValue: () => ({ silent: "25 seconds", reporting: "10 minutes", every: "10 seconds" })
})

/**
 * Progress notifications of the current request. `heard` is false when the client gave no progress token, and `send`
 * then does nothing.
 *
 * @internal
 */
export interface Progress {
  readonly heard: boolean
  readonly send: (message: string) => Effect.Effect<void>
}

/**
 * Reads the current request's progress token. MCP requires `progress` to increase with every notification.
 *
 * @internal
 */
export const progressOf = Effect.fnUntraced(function*(registry: McpServer.McpServer["Service"]) {
  const progressToken = (yield* McpSchema.McpRequestContext).requestMetadata?.progressToken
  if (typeof progressToken !== "string" && typeof progressToken !== "number") {
    return { heard: false, send: () => Effect.void } satisfies Progress
  }

  let progress = 0

  return {
    heard: true,
    send: (message) =>
      registry.notifications["notifications/progress"]({ progressToken, progress: ++progress, message })
  } satisfies Progress
})

/**
 * Runs `work` while telling the client every so often that it goes on, so neither side takes the silence for a lost
 * connection.
 *
 * @internal
 */
export const reported = Effect.fnUntraced(
  function*<A, E, R>(work: Effect.Effect<A, E, R>, progress: Progress, message: string) {
    if (!progress.heard) return yield* work

    const { every } = yield* OwnerWait
    const reports = Effect.sleep(every).pipe(Effect.andThen(progress.send(message)), Effect.forever)

    return yield* Effect.raceFirst(work, reports)
  }
)

/**
 * Runs `work`, which waits for the owner, for as long as this request may wait. It succeeds with `None` when that time
 * ends first.
 *
 * @internal
 */
export const patiently = Effect.fnUntraced(
  function*<A, E, R>(work: Effect.Effect<A, E, R>, progress: Progress) {
    const { silent, reporting } = yield* OwnerWait
    const message = "Waiting for the owner's approval"

    yield* progress.send(message)

    return yield* reported(work, progress, message).pipe(Effect.timeoutOption(progress.heard ? reporting : silent))
  }
)
