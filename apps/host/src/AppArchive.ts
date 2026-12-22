/**
 * A portable logical copy with a separate recipient. Only the offline verifier receives the identity.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomUUID } from "node:crypto"

import { awaitDocker } from "./Docker.ts"
import { DockerFailed, HostPrecondition, HostStateInvalid, HostUsage } from "./HostError.ts"
import { installation } from "./Installation.ts"
import { runtime } from "./Runtime.ts"

// A logical export or its verification reads every row once. Two hours covers the largest app database we admit.
const deadline = "2 hours"

/**
 * Export an application's data as an archive encrypted for a recipient.
 * @internal
 */
export const appArchive = Effect.fnUntraced(function*(input: {
  slug: string
  recipient: string
  identity: string
  file?: string
}) {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(input.slug) || !/^age1(?:pq1)?[0-9a-z]{58,2048}$/.test(input.recipient)) {
    return yield* new HostUsage({ message: "Supply an application slug and an age recipient." })
  }
  const host = yield* installation
  if (!host.state) {
    return yield* new HostPrecondition({ message: "Deploy the host first.", next: "Run envoyos deploy." })
  }
  const stack = yield* runtime(host, host.state.current)
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const backups = path.resolve("backups")
  const unwritable = (file: string) => () =>
    new HostStateInvalid({ message: "Cannot write the application export.", file })
  const work = yield* fs.makeTempDirectoryScoped({ directory: backups }).pipe(Effect.mapError(unwritable(backups)))
  const pending = path.join(work, "application.age")
  if (input.file !== undefined) {
    yield* fs.copyFile(input.file, pending).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the application archive.", file: input.file }))
    )
  } else {
    const command = "compose run"
    yield* Effect.gen(function*() {
      const child = yield* spawner.spawn(stack.composeCommand([
        "run",
        "--rm",
        "--no-deps",
        "-T",
        "--entrypoint",
        "sh",
        "backup",
        "/maintenance/application.sh",
        "export",
        input.slug,
        input.recipient
      ])).pipe(
        Effect.mapError(() => new DockerFailed({ message: "Docker is not available.", command, reason: "Spawn" }))
      )
      const [, exitCode] = yield* Effect.all([
        Stream.run(child.stdout, fs.sink(pending)).pipe(Effect.mapError(unwritable(pending))),
        child.exitCode.pipe(
          Effect.mapError(() =>
            new DockerFailed({ message: "Application export stopped unexpectedly.", command, reason: "Spawn" })
          )
        )
      ], { concurrency: 2 })
      if (exitCode !== 0) {
        return yield* new DockerFailed({
          message: "Application export failed with exit " + exitCode + ".",
          command,
          reason: "Exit",
          exitCode
        })
      }
    }).pipe(
      Effect.timeoutOrElse({
        duration: deadline,
        orElse: () =>
          Effect.fail(new DockerFailed({ message: "Application export timed out.", command, reason: "Timeout" }))
      }),
      // Close the export child here, so a timeout stops it before the verifier starts.
      Effect.scoped
    )
  }
  // The file is encrypted and the parent stays private. The verifier runs as postgres.
  yield* fs.chmod(pending, 0o644).pipe(Effect.mapError(unwritable(pending)))
  yield* awaitDocker(
    "run --rm",
    ChildProcess.make("docker", [
      "run",
      "--rm",
      "-i",
      "--network",
      "none",
      "--user",
      "postgres",
      "--read-only",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges:true",
      "--tmpfs",
      "/tmp:size=32m",
      "--mount",
      "type=volume,destination=/var/lib/postgresql",
      "--mount",
      "type=bind,src=" + pending + ",dst=/input.age,readonly",
      "--entrypoint",
      "sh",
      stack.release.images.maintenance,
      "/maintenance/application.sh",
      "verify",
      input.recipient,
      input.slug
    ], { stdin: fs.stream(input.identity), stdout: "inherit", stderr: "inherit", forceKillAfter: "5 seconds" }),
    { timeout: deadline, capture: false }
  ).pipe(
    Effect.mapError((error) =>
      error.reason === "Exit"
        ? new DockerFailed({
          message: "Archive verification failed. Check the recipient, identity, archive and import diagnostics.",
          command: error.command,
          reason: error.reason,
          exitCode: error.exitCode
        })
        : error
    )
  )
  if (input.file === undefined) {
    const file = "backups/" + input.slug + "-" + randomUUID() + ".age"
    yield* fs.chmod(pending, 0o600).pipe(Effect.mapError(unwritable(pending)))
    yield* fs.rename(pending, file).pipe(Effect.mapError(unwritable(file)))
    yield* Console.log("Verified application export", file)
  }
}, Effect.scoped)
