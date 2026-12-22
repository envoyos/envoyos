/**
 * Restore the portable kit on an isolated Docker host before starting any workload.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import { Console, Effect, FileSystem, Path, Redacted, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { docker } from "./Docker.ts"
import { download, installation, write, writeText } from "./Installation.ts"
import { decodeRelease } from "./Manifest.ts"
import { enrollRecovery, freshVolume, recoverArchive } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"

declare const __CLI_VERSION__: string
declare const __PUBLISHER_PEM__: string
declare const __DEFAULT_FEED__: string

const extract = `set -eu
umask 077
if [ -f /kit.age ]; then age -d -o /tmp/kit.tar /kit.age; else cat >/tmp/kit.tar; fi
tar -tvf /tmp/kit.tar >/tmp/entries
if grep -qv '^[-d]' /tmp/entries; then echo 'Unexpected link or special file in recovery kit.' >&2; exit 1; fi
tar -tf /tmp/kit.tar >/tmp/paths
if grep -Ev '^(secrets|state|branding|env)/|^(\\.env|publisher\\.pem|state\\.json)$' /tmp/paths >/dev/null; then exit 1; fi
if grep -Eq '(^|/)\\.\\.(/|$)' /tmp/paths; then exit 1; fi
tar --no-same-owner -xpf /tmp/kit.tar -C /out
find /out -perm /6000 -exec chmod u-s,g-s {} +
cd /out
test "$(sha256sum secrets/vault | cut -d' ' -f1)" = "$(cat state/managed/evidence/vault)" || {
  echo 'Recovery kit vault fingerprint mismatch.' >&2; exit 1;
}`

const decrypt = Effect.fnUntraced(function*(kit: string | Redacted.Redacted<Buffer>, work: string, image: string) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const uid = process.getuid?.() ?? 0
  const gid = process.getgid?.() ?? 0
  const code = yield* spawner.exitCode(ChildProcess.make("docker", [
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
    stderr: typeof kit === "string" ? "inherit" : "ignore"
  }))
  if (Number(code) === 125) {
    return yield* Effect.fail("Docker could not start the kit reader. Check image access and bind mounts.")
  }
  if (code !== 0) {
    return yield* Effect.fail("Could not decrypt the recovery kit. Check the passphrase, file and terminal.")
  }
})

/** @internal */
export const recoveryRelease = Effect.fnUntraced(function*(manifest: string, key: string) {
  const fs = yield* FileSystem.FileSystem
  const version = typeof __CLI_VERSION__ === "string" ? __CLI_VERSION__ : ""
  const feed = typeof __DEFAULT_FEED__ === "string" ? __DEFAULT_FEED__ : ""
  const publisher = key ? yield* fs.readFileString(key) : typeof __PUBLISHER_PEM__ === "string" ? __PUBLISHER_PEM__ : ""
  if (!publisher || (!manifest && !feed)) return yield* Effect.fail("This build requires --manifest and --key.")
  const channel = version.split(/[-.]/)[3] ?? "stable"
  const url = feed.replace(/\/channels$/, "/v" + version) + "/" + channel + ".json"
  const raw = manifest ? yield* fs.readFileString(manifest) : (yield* download(url, 1048576)).toString()
  const release = yield* Effect.try({
    try: () => decodeRelease(raw, publisher),
    catch: () => "Invalid recovery release signature."
  })
  if (version && release.version !== version) return yield* Effect.fail("Use the CLI matching the recovery release.")
  return { publisher, release }
})

const blank = Effect.fnUntraced(function*(project: string) {
  const labels = ["--filter", "label=com.docker.compose.project=" + project, "-q"]
  if (
    (yield* docker(["ps", "-a", ...labels])) || (yield* docker(["network", "ls", ...labels])) ||
    (yield* docker(["network", "ls", "--filter", "label=envoyos.project=" + project, "-q"])) ||
    (yield* docker(["volume", "ls", "--format", "{{.Name}}"])).split("\n").some((name) =>
      name.startsWith(project + "_") || name.startsWith(project + "-")
    )
  ) {
    return yield* Effect.fail("This Docker host already has resources for " + project + ". Use a blank recovery host.")
  }
})

/** @internal */
export const stageKit = Effect.fnUntraced(function*(
  kit: string | Redacted.Redacted<Buffer>,
  { publisher, release }: Effect.Success<ReturnType<typeof recoveryRelease>>
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(".")
  if ((yield* fs.readDirectory(root)).some((name) => name !== ".operation")) {
    return yield* Effect.fail("Run recover in a new empty directory.")
  }
  if (/[,:\n\r"]/.test(root)) return yield* Effect.fail("Use a simple recovery directory path.")
  yield* fs.chmod(root, 0o700)

  const work = yield* fs.makeTempDirectoryScoped({ directory: path.join(root, ".operation") })
  yield* decrypt(kit, work, release.images.maintenance)

  const host = yield* Effect.scoped(Effect.gen(function*() {
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(work)), () => Effect.sync(() => process.chdir(root)))
    if ((yield* fs.readFileString("publisher.pem")).trim() !== publisher.trim()) {
      return yield* Effect.fail("Kit publisher mismatch.")
    }

    const host = yield* installation
    if (!host.state || !host.active || JSON.stringify(host.active) !== JSON.stringify(release)) {
      return yield* Effect.fail("Use the signed release matching this kit.")
    }
    yield* blank(host.config.project)

    return { ...host, state: host.state, active: host.active }
  }))

  return { work, host }
})

/** @internal */
export const recoverKit = Effect.fn("Host.recoverKit")(function*(input: {
  kit: string | Redacted.Redacted<Buffer>
  owner?: { username: string; password: Redacted.Redacted<string> }
  snapshot: string
  archive: string
  fenced: boolean
  manifest: string
  key: string
}) {
  if (!input.fenced) return yield* Effect.fail("Stop the old host and all workers, then pass --fenced.")
  if (!/^[0-9a-f]{64}$/.test(input.snapshot)) return yield* Effect.fail("Supply a full snapshot ID from archive list.")
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = path.resolve(".")
  const kit = typeof input.kit === "string" ? path.resolve(input.kit) : input.kit
  const archive = input.archive ? path.resolve(input.archive) : ""
  if ([typeof kit === "string" ? kit : "", archive].some((value) => /[,:\n\r"]/.test(value))) {
    return yield* Effect.fail("Use simple recovery paths without punctuation such as commas or colons.")
  }
  if (typeof kit === "string" && (yield* fs.stat(kit)).type !== "File") {
    return yield* Effect.fail("Supply an encrypted kit file.")
  }
  if (archive && (yield* fs.stat(path.join(archive, "repository", "config"))).type !== "File") {
    return yield* Effect.fail("Supply the archive directory containing repository/config.")
  }
  const signed = yield* recoveryRelease(input.manifest, input.key)
  const { work, host } = yield* stageKit(kit, signed)
  yield* Effect.scoped(Effect.gen(function*() {
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(work)), () => Effect.sync(() => process.chdir(root)))
    if (typeof kit === "string" && !!Redacted.value(host.source).BACKUP_BUCKET === !!archive) {
      return yield* Effect.fail(
        archive
          ? "This kit uses a remote repository. Omit --archive."
          : "Supply --archive with a copy of the local backup volume."
      )
    }
    yield* fs.makeDirectory("backups", { mode: 0o700 })
    yield* fs.makeDirectory("releases")
    yield* fs.makeDirectory("control")
    yield* fs.chmod("control", 0o1733)
    // A new key only invalidates a request that was in flight on the lost host.
    if (!(yield* fs.exists("secrets/control_key"))) yield* writeText("secrets/control_key", secretHex(), 0o444)
    const current = { ...host.state.current, volume: freshVolume(host) }
    const db = yield* runtime(host, current)
    yield* db.compose(["config", "--quiet"])
    yield* Console.log("Restoring " + host.config.project + " into " + current.volume + ". Leave the old host offline.")
    yield* Effect.gen(function*() {
      if (archive) {
        yield* db.compose([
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
      yield* recoverArchive(db, current.volume, input.snapshot, typeof kit !== "string" && !archive)
      if (input.owner) yield* enrollRecovery(db, input.snapshot, input.owner.username, input.owner.password)
      yield* write("state.json", { current, previous: null })
    }).pipe(Effect.onExit((exit) =>
      // The blank-host check above excludes every pre-existing volume in this namespace, so a failed run removes
      // only what it created and the retry starts from a blank host again.
      db.compose(["down", ...exit._tag === "Failure" ? ["--volumes"] : []]).pipe(Effect.orDie)
    ))
  }))
  for (const name of (yield* fs.readDirectory(work)).filter((name) => name !== "state.json").concat("state.json")) {
    if (yield* fs.exists(path.join(root, name))) {
      return yield* Effect.fail("Recovery directory changed. Check the target.")
    }
    yield* fs.rename(path.join(work, name), path.join(root, name))
  }
  if (!input.owner) {
    yield* Console.log(
      "Recovered with services stopped. Use envoyos archive restore-files for a replacement bucket. Verify storage and old-host isolation before running envoyos recover-owner and envoyos start. Start apps individually in Console."
    )
  }
})
