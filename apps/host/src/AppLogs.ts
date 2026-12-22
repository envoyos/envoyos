/**
 * Reduce managed container output to fixed labels before it leaves the host.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLog } from "@envoyos/protocol/DiagnosticsHost"
import { DateTime, Effect, Option, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import type { Deployment } from "./AppCompose.ts"
import { container } from "./AppRoutes.ts"
import { CapacityExceeded, DockerFailed } from "./HostError.ts"

const topics = [
  [/\b(migration|migrator)\b/i, "Migration"],
  [/\b(database|postgres|postgresql|sqlerror|pool)\b/i, "Database"],
  [/\b(worker|job|outbox)\b/i, "Worker"],
  [/\b(issuer|bootstrap)\b/i, "Sign-in"],
  [/\b(storage|upload)\b/i, "Storage"],
  [/\b(request|http)\b/i, "Request"]
] as const

/**
 * Parse container log output into timestamped entries with secrets redacted.
 * @internal
 */
export function redactLogs(output: string): Array<typeof AppLog.Type> {
  const entries: Array<typeof AppLog.Type> = []

  for (const line of output.split("\n")) {
    const prefix = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{9}Z) (.*)$/.exec(line)
    if (!prefix) continue

    const at = DateTime.make(prefix[1])
    if (Option.isNone(at)) continue

    const text = prefix[2].slice(0, 512)
    const severity = /\b(ERROR|FATAL|WARN(?:ING)?|INFO|DEBUG|TRACE)\b/i.exec(text)?.[1].toUpperCase()
    const level = severity === "FATAL" || severity === "ERROR"
      ? "Error"
      : severity?.startsWith("WARN")
      ? "Warning"
      : severity
      ? "Info"
      : "Other"
    const topic = topics.find(([pattern]) => pattern.test(text))?.[1] ?? "Application"

    entries.push({ at: DateTime.toEpochMillis(at.value), level, topic })
  }

  return entries.sort((a, b) => b.at - a.at).slice(0, 20)
}

/**
 * Read the recent logs of an app container.
 * @internal
 */
export const readLogs = Effect.fnUntraced(
  function*(app: Deployment) {
    const id = yield* container(app, true)
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawner.spawn(ChildProcess.make("docker", [
      "logs",
      "--timestamps",
      "--since",
      "1h",
      "--tail",
      "20",
      id
    ], { stdin: "ignore" }))

    // Docker limits the line count but a single line can still exhaust the agent.
    const chunks: Array<Uint8Array> = []
    let bytes = 0

    yield* Stream.runForEach(child.all, (chunk) => {
      bytes += chunk.length
      if (bytes > 65536) {
        return Effect.fail(
          new CapacityExceeded({ message: "The application log sample is too large.", available: 65536 })
        )
      }

      chunks.push(chunk)
      return Effect.void
    })

    const exitCode = yield* child.exitCode
    if (exitCode !== 0) {
      return yield* new DockerFailed({
        message: "The application log sample is unavailable.",
        command: "logs --timestamps",
        reason: "Exit",
        exitCode
      })
    }

    return redactLogs(Buffer.concat(chunks).toString("utf8"))
  },
  Effect.scoped,
  Effect.timeout("3 seconds"),
  Effect.orElseSucceed(() => undefined)
)
