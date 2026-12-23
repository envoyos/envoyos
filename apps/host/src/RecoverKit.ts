/**
 * Restore the portable kit on an isolated Docker host before starting any workload.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import { Console, Effect, FileSystem, Option, Path, Redacted, Stream } from "effect"
import { ChildProcess } from "effect/process"

import { awaitDocker, docker } from "./Docker.ts"
import { routingContainers } from "./DomainProxy.ts"
import { DockerFailed, HostStateInvalid, HostUsage, RecoveryRefused, ReleaseRejected } from "./HostError.ts"
import { download, installationIn } from "./Installation.ts"
import { channelOf, decodeRelease } from "./Manifest.ts"
import { enrollRecovery, freshVolume, recoverArchive } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"
import { write, writeText } from "./StateFile.ts"

declare const __CLI_VERSION__: string
declare const __PUBLISHER_PEM__: string
declare const __DEFAULT_FEED__: string

const extract = `set -eu
umask 077
if [ -f /kit.age ]; then age -d -o /tmp/kit.tar /kit.age; else cat >/tmp/kit.tar; fi
tar -tvf /tmp/kit.tar >/tmp/entries
tar -tf /tmp/kit.tar >/tmp/paths
if grep -qv '^[-d]' /tmp/entries || grep -Ev '^(secrets|state|branding|env)/|^(\\.env|publisher\\.pem|state\\.json|kit-format)$' /tmp/paths >/dev/null ||
   grep -Eq '(^|/)\\.\\.(/|$)' /tmp/paths; then
  echo 'Unexpected entry in recovery kit.' >&2; exit 3
fi
test "$(tar -xOf /tmp/kit.tar kit-format 2>/dev/null)" = 1 || { echo 'Unsupported recovery kit format.' >&2; exit 5; }
tar --no-same-owner --exclude=kit-format -xpf /tmp/kit.tar -C /out
find /out -perm /6000 -exec chmod u-s,g-s {} +
cd /out
test "$(sha256sum secrets/vault | cut -d' ' -f1)" = "$(cat state/managed/evidence/vault)" || {
  echo 'Recovery kit vault fingerprint mismatch.' >&2; exit 4;
}`

const unwritable = (file: string) =>
  new HostStateInvalid({ message: "Cannot write " + file + " in the recovery directory.", file })

// The reader exits 3 for an entry outside the kit layout, 4 for a vault that does not match its fingerprint and 5 for a
// kit of another format.
const decrypt = Effect.fnUntraced(function*(kit: string | Redacted.Redacted<Buffer>, work: string, image: string) {
  const uid = process.getuid?.() ?? 0
  const gid = process.getgid?.() ?? 0
  yield* awaitDocker(
    "run --rm",
    ChildProcess.make("docker", [
      "run",
      "--rm",
      typeof kit === "string" ? "-it" : "-i",
      "--user",
      uid + ":" + gid,
      "--network",
      "none",
      "--read-only",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges:true",
      "--tmpfs",
      "/tmp:size=96m",
      ...typeof kit === "string" ? ["--mount", "type=bind,src=" + kit + ",dst=/kit.age,readonly"] : [],
      "--mount",
      "type=bind,src=" + work + ",dst=/out",
      "--entrypoint",
      "sh",
      image,
      "-ec",
      extract
    ], {
      stdin: typeof kit === "string" ? "inherit" : Stream.succeed(Redacted.value(kit)),
      // Docker combines both streams on stdout when using a TTY. Keep the age prompt on stderr.
      stdout: typeof kit === "string" ? 2 : "ignore",
      stderr: typeof kit === "string" ? "inherit" : "ignore",
      forceKillAfter: "5 seconds"
    }),
    {
      // A prompted kit waits for the owner to type the passphrase. A piped kit only extracts a few megabytes.
      timeout: typeof kit === "string" ? "15 minutes" : "2 minutes",
      capture: false
    }
  ).pipe(Effect.mapError((error) => {
    if (error.reason !== "Exit") return error
    if (error.exitCode === 125) {
      return new DockerFailed({
        message: "Docker could not start the kit reader. Check image access and bind mounts.",
        command: error.command,
        reason: error.reason,
        exitCode: error.exitCode
      })
    }
    return new RecoveryRefused({
      message: error.exitCode === 3
        ? "Unexpected entry in recovery kit."
        : error.exitCode === 4
        ? "Recovery kit vault fingerprint mismatch."
        : error.exitCode === 5
        ? "This recovery kit has an unsupported format. Use the CLI release that saved it."
        : "Could not decrypt the recovery kit. Check the passphrase, file and terminal.",
      reason: "Mismatch"
    })
  }))
})

/**
 * Read and verify the release a recovery kit names.
 * @internal
 */
export const recoveryRelease = Effect.fnUntraced(function*(manifest: string, key: string) {
  const fs = yield* FileSystem.FileSystem
  const version = typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : ""
  const feed = typeof __DEFAULT_FEED__ === "string" ? __DEFAULT_FEED__ : ""
  const unreadable = (file: string) => new HostUsage({ message: "Cannot read " + file + ". Check the path." })
  const publisher = key
    ? yield* fs.readFileString(key).pipe(Effect.mapError(() => unreadable(key)))
    : typeof __PUBLISHER_PEM__ === "string"
    ? __PUBLISHER_PEM__
    : ""
  if (!publisher || (!manifest && !feed)) {
    return yield* new HostUsage({ message: "This build requires --manifest and --key." })
  }
  const channel = Option.getOrElse(channelOf(version), () => "stable")
  const url = feed.replace(/\/channels$/, "/v" + version) + "/" + channel + ".json"
  const raw = manifest
    ? yield* fs.readFileString(manifest).pipe(Effect.mapError(() => unreadable(manifest)))
    : (yield* download(url, 1048576)).toString()
  const release = yield* Effect.try({
    try: () => decodeRelease(raw, publisher),
    catch: () => new ReleaseRejected({ message: "Invalid recovery release signature.", reason: "Signature" })
  })
  if (version && release.version !== version) {
    return yield* new ReleaseRejected({ message: "Use the CLI matching the recovery release.", reason: "Version" })
  }
  return { publisher, release }
})

const blank = Effect.fnUntraced(function*(project: string) {
  const labels = ["--filter", "label=com.docker.compose.project=" + project, "-q"]
  if (
    (yield* docker(["ps", "-a", ...labels])) || (yield* docker(["network", "ls", ...labels])) ||
    (yield* docker(["network", "ls", "--filter", "label=envoyos.project=" + project, "-q"])) ||
    (yield* routingContainers(project)).length ||
    (yield* docker(["volume", "ls", "--format", "{{.Name}}"])).split("\n").some((name) =>
      name.startsWith(project + "_") || name.startsWith(project + "-")
    )
  ) {
    return yield* new RecoveryRefused({
      message: "This Docker host already has resources for " + project + ". Use a blank recovery host.",
      reason: "Occupied"
    })
  }
})

/**
 * Unpack a recovery kit into the installation directory.
 * @internal
 */
export const stageKit = Effect.fnUntraced(function*(
  kit: string | Redacted.Redacted<Buffer>,
  { publisher, release }: Effect.Success<ReturnType<typeof recoveryRelease>>
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(".")

  const entries = yield* fs.readDirectory(root).pipe(Effect.mapError(() => unwritable(root)))
  if (entries.some((name) => name !== ".operation")) {
    return yield* new RecoveryRefused({ message: "Run recover in a new empty directory.", reason: "Occupied" })
  }
  if (/[,:\n\r"]/.test(root)) {
    return yield* new HostUsage({ message: "Use a recovery directory path without commas, colons or quotes." })
  }

  const work = yield* fs.chmod(root, 0o700).pipe(
    Effect.andThen(fs.makeTempDirectoryScoped({ directory: path.join(root, ".operation") })),
    Effect.mapError(() => unwritable(root))
  )
  yield* decrypt(kit, work, release.images.maintenance)

  const kitPublisher = yield* fs.readFileString(path.join(work, "publisher.pem")).pipe(
    Effect.mapError(() =>
      new HostStateInvalid({ message: "The recovery kit has no publisher.pem.", file: "publisher.pem" })
    )
  )
  if (kitPublisher.trim() !== publisher.trim()) {
    return yield* new ReleaseRejected({
      message: "The kit names a different release publisher. Use the signed release matching this kit.",
      reason: "Mismatch"
    })
  }

  const host = yield* installationIn(work)
  if (!host.state || !host.active || JSON.stringify(host.active) !== JSON.stringify(release)) {
    return yield* new ReleaseRejected({ message: "Use the signed release matching this kit.", reason: "Mismatch" })
  }
  yield* blank(host.config.project)

  return { work, host: { ...host, state: host.state, active: host.active } }
})

/**
 * Recover an installation from a kit, a snapshot and an archive.
 * @internal
 */
export const recoverKit = Effect.fn("Host.recoverKit")(function*(input: {
  kit: string | Redacted.Redacted<Buffer>
  owner?: { username: string; password: Redacted.Redacted<string> }
  snapshot: string
  archive: string
  fenced: boolean
  manifest: string
  key: string
}) {
  if (!input.fenced) {
    return yield* new RecoveryRefused({
      message: "Stop the old host and all workers, then pass --fenced.",
      reason: "Unfenced"
    })
  }
  if (!/^[0-9a-f]{64}$/.test(input.snapshot)) {
    return yield* new HostUsage({ message: "Supply a full snapshot ID from archive list." })
  }

  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(".")
  const kit = typeof input.kit === "string" ? path.resolve(input.kit) : input.kit
  const archive = input.archive ? path.resolve(input.archive) : ""
  if ([typeof kit === "string" ? kit : "", archive].some((value) => /[,:\n\r"]/.test(value))) {
    return yield* new HostUsage({
      message: "Use simple recovery paths without punctuation such as commas or colons."
    })
  }

  const isFile = (file: string, usage: HostUsage) =>
    fs.stat(file).pipe(
      Effect.mapError(() => usage),
      Effect.flatMap((info) => info.type === "File" ? Effect.void : Effect.fail(usage))
    )
  if (typeof kit === "string") yield* isFile(kit, new HostUsage({ message: "Supply an encrypted kit file." }))
  if (archive) {
    yield* isFile(
      path.join(archive, "repository", "config"),
      new HostUsage({ message: "Supply the archive directory containing repository/config." })
    )
  }

  const signed = yield* recoveryRelease(input.manifest, input.key)
  const { work, host } = yield* stageKit(kit, signed)

  yield* Effect.scoped(Effect.gen(function*() {
    if (typeof kit === "string" && !!Redacted.value(host.source).BACKUP_BUCKET === !!archive) {
      return yield* new HostUsage({
        message: archive
          ? "This kit uses a remote repository. Omit --archive."
          : "Supply --archive with a copy of the local backup volume."
      })
    }

    const at = (file: string) => path.join(work, file)
    yield* Effect.gen(function*() {
      yield* fs.makeDirectory(at("backups"), { mode: 0o700 })
      yield* fs.makeDirectory(at("releases"))
      yield* fs.makeDirectory(at("control"))
      yield* fs.chmod(at("control"), 0o1733)
    }).pipe(Effect.mapError(() => unwritable(work)))

    // A new key only invalidates a request that was in flight on the lost host.
    const keyed = yield* fs.exists(at("secrets/control_key")).pipe(
      Effect.mapError(() => unwritable("secrets/control_key"))
    )
    if (!keyed) yield* writeText(at("secrets/control_key"), secretHex(), 0o444)

    const current = { ...host.state.current, volume: freshVolume(host) }
    const stack = yield* runtime(host, current)
    yield* stack.compose(["config", "--quiet"])
    yield* Console.log("Restoring " + host.config.project + " into " + current.volume + ". Leave the old host offline.")

    yield* Effect.gen(function*() {
      if (archive) {
        yield* stack.compose([
          "run",
          "--rm",
          "--no-deps",
          "-T",
          "-v",
          archive + ":/source:ro",
          "--entrypoint",
          "sh",
          "provision",
          "-ec",
          "test -z \"$(ls -A /archive)\"; cp -R /source/repository /archive/; chown -R postgres:postgres /archive; chmod 700 /archive"
        ], { timeout: "2 hours" })
      }
      yield* recoverArchive(stack, current.volume, input.snapshot, typeof kit !== "string" && !archive)
      if (input.owner) yield* enrollRecovery(stack, input.snapshot, input.owner.username, input.owner.password)
      yield* write(at("state.json"), { current, previous: null })
    }).pipe(Effect.onExit((exit) =>
      // The blank-host check above excludes every pre-existing volume in this namespace, so a failed run removes
      // only what it created and the retry starts from a blank host again.
      stack.compose(["down", ...exit._tag === "Failure" ? ["--volumes"] : []]).pipe(Effect.orDie)
    ))
  }))

  const restored = yield* fs.readDirectory(work).pipe(Effect.mapError(() => unwritable(work)))
  for (const name of restored.filter((name) => name !== "state.json").concat("state.json")) {
    const target = path.join(root, name)
    if (yield* fs.exists(target).pipe(Effect.mapError(() => unwritable(target)))) {
      return yield* new RecoveryRefused({
        message: "Recovery directory changed. Check the target.",
        reason: "Occupied"
      })
    }
    yield* fs.rename(path.join(work, name), target).pipe(Effect.mapError(() => unwritable(target)))
  }
  if (!input.owner) {
    yield* Console.log(
      "Recovered with services stopped. Use envoyos archive restore-files for a replacement bucket. Verify storage and old-host isolation before running envoyos recover-owner and envoyos start. Start apps individually in Console."
    )
  }
})
