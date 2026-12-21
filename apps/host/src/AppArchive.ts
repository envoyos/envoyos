/**
 * A portable logical copy with a separate recipient. Only the offline verifier receives the identity.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomUUID } from "node:crypto"

import { installation } from "./Installation.ts"
import { runtime } from "./Runtime.ts"

/** @internal */
export const appArchive = Effect.fnUntraced(function*(input: {
  slug: string
  recipient: string
  identity: string
  file?: string
}) {
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(input.slug) || !/^age1(?:pq1)?[0-9a-z]{58,2048}$/.test(input.recipient)) {
    return yield* Effect.fail("Supply an application slug and an age recipient.")
  }
  const host = yield* installation
  if (!host.state) return yield* Effect.fail("Deploy the host first.")
  const db = yield* runtime(host, host.state.current)
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const work = yield* fs.makeTempDirectoryScoped({ directory: path.resolve("backups") })
  const pending = path.join(work, "application.age")
  if (input.file !== undefined) {
    yield* fs.copyFile(input.file, pending)
  } else {
    const child = yield* spawner.spawn(db.composeCommand([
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
    ]))
    yield* Stream.run(child.stdout, fs.sink(pending))
    if ((yield* child.exitCode) !== 0) return yield* Effect.fail("Application export failed.")
  }
  // The file is encrypted and the parent stays private. The verifier runs as postgres.
  yield* fs.chmod(pending, 0o644)
  const code = yield* spawner.exitCode(ChildProcess.make("docker", [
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
    db.release.images.maintenance,
    "/maintenance/application.sh",
    "verify",
    input.recipient,
    input.slug
  ], { stdin: fs.stream(input.identity), stdout: "inherit", stderr: "inherit" }))
  if (code !== 0) return yield* Effect.fail("Check the recipient, identity, archive and import diagnostics.")
  if (input.file === undefined) {
    const file = "backups/" + input.slug + "-" + randomUUID() + ".age"
    yield* fs.chmod(pending, 0o600)
    yield* fs.rename(pending, file)
    yield* Console.log("Verified application export", file)
  }
}, Effect.scoped)
