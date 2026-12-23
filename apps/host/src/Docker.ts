/**
 * Host-only Docker transport. Every call has a deadline, sends credentials on stdin and keeps child stderr out of
 * the error: it is logged redacted at Debug instead.
 * @stability unstable
 * @since 0.0.1
 */
import { type Duration, Effect, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

import { DockerFailed } from "./HostError.ts"

/**
 * Options for one Docker call. `input` is written to stdin. `timeout` defaults to 30 seconds, enough for `ps`,
 * `inspect`, `network`, `volume` and a short `exec`; pass a longer one for pulls, migrations, archives and restores.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DockerOptions {
  readonly input?: string | undefined
  readonly timeout?: Duration.Input | undefined
  /** Keep stdout on a failed exit, for a command whose stdout carries its own redacted failure report. */
  readonly keepOutput?: boolean | undefined
}

/**
 * Remove credentials from a diagnostic before it is logged: 64-hex secrets, passwords in connection strings,
 * bearer tokens and `password=` pairs.
 * @stability unstable
 * @category redaction
 * @since 0.0.1
 */
export const redact = (text: string): string =>
  text
    .replace(/\b[a-fA-F0-9]{64}\b/g, "…")
    .replace(/(postgres(?:ql)?:\/\/)[^@\s/]*@/gi, "$1…@")
    .replace(/(Bearer\s+)\S+/gi, "$1…")
    .replace(/(password=)\S+/gi, "$1…")

/**
 * Wait for a spawned Docker command with a deadline. On timeout or interruption the scope sends SIGTERM to the
 * process group and SIGKILL five seconds later, so a wedged daemon cannot hold the host lock.
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const awaitDocker = Effect.fnUntraced(function*(
  command: string,
  process: ChildProcess.Command,
  options: {
    readonly timeout?: Duration.Input | undefined
    readonly capture: boolean
    readonly keepOutput?: boolean | undefined
  }
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(process).pipe(
    Effect.mapError(() => new DockerFailed({ message: "Docker is not available.", command, reason: "Spawn" }))
  )

  // Drain both pipes together so a chatty stderr cannot block stdout.
  const [output, diagnostic, exitCode] = yield* Effect.all([
    options.capture ? child.stdout.pipe(Stream.decodeText(), Stream.mkString) : Effect.succeed(""),
    options.capture ? child.stderr.pipe(Stream.decodeText(), Stream.mkString) : Effect.succeed(""),
    child.exitCode
  ], { concurrency: 3 }).pipe(
    Effect.mapError(() =>
      new DockerFailed({ message: "Docker " + command + " stopped unexpectedly.", command, reason: "Spawn" })
    ),
    Effect.timeoutOrElse({
      duration: options.timeout ?? "30 seconds",
      orElse: () =>
        Effect.fail(new DockerFailed({ message: "Docker " + command + " timed out.", command, reason: "Timeout" }))
    })
  )

  if (exitCode !== 0) {
    yield* Effect.logDebug("Docker failed", { command, exitCode, stderr: redact(diagnostic.slice(0, 4096)) })

    return yield* new DockerFailed({
      message: "Docker " + command + " failed with exit " + exitCode + ".",
      command,
      reason: "Exit",
      exitCode,
      ...options.keepOutput && { output: output.trim() }
    })
  }

  return output.trim()
}, Effect.scoped)

/**
 * Run `docker` with `args` and return its trimmed stdout.
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const docker = (args: ReadonlyArray<string>, options: DockerOptions = {}) =>
  awaitDocker(
    args.slice(0, 2).join(" "),
    ChildProcess.make("docker", args, {
      stdin: options.input === undefined ? "ignore" : Stream.make(Buffer.from(options.input)),
      stdout: "pipe",
      stderr: "pipe",
      forceKillAfter: "5 seconds"
    }),
    { timeout: options.timeout, capture: true, keepOutput: options.keepOutput }
  )

/**
 * Run SQL through `psql` inside a PostgreSQL container. `sql` goes on stdin, so passwords never reach argv, and a
 * 10 second `lock_timeout` keeps a held lock from stalling the caller until its deadline.
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const psql = (
  container: string,
  database: string,
  sql: string,
  options: {
    readonly user: string
    readonly arguments?: ReadonlyArray<string> | undefined
    readonly timeout?: Duration.Input | undefined
  }
) =>
  docker([
    "exec",
    "-i",
    container,
    "psql",
    "-XwqAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    options.user,
    "-d",
    database,
    ...options.arguments ?? []
  ], { input: "SET lock_timeout = '10s';\n" + sql, timeout: options.timeout })

/**
 * Full IDs of the containers Compose runs for `service` in `project`, one per line, or an empty string. With
 * `all`, stopped containers count too.
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const composeService = (project: string, service: string, options: { readonly all?: boolean } = {}) =>
  docker([
    "ps",
    ...options.all ? ["-a"] : [],
    "--filter",
    "label=com.docker.compose.project=" + project,
    "--filter",
    "label=com.docker.compose.service=" + service,
    "--quiet",
    "--no-trunc"
  ])
