/**
 * Installation state: upgrade rules, the all-or-nothing first write and `envoyos install` through the CLI.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Config, Effect, FileSystem, Layer, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createHash, generateKeyPairSync } from "node:crypto"
import { createServer } from "node:http"
import process from "node:process"

import { Cli } from "../../cli/test/fixtures/Cli.ts"
import { initialize, upgradeProblem } from "../src/Installation.ts"
import { encodeRelease } from "../src/Manifest.ts"
import { signedRelease } from "./fixtures/Releases.ts"

const choices = (pem: string) => ({
  pem,
  name: "",
  domain: "example.org",
  feed: "https://example.org/channels",
  channel: "stable" as const,
  mode: "notify" as const,
  port: 8080,
  valkey: false
})

const publicPem = () => generateKeyPairSync("ed25519").publicKey.export({ format: "pem", type: "spki" }).toString()

const scratch = Effect.fnUntraced(function*(prefix: string) {
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory("research/scratchpad", { recursive: true })
  return yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix })
})
layer(Layer.merge(Cli.layer, NodeServices.layer), { concurrent: true })("Installation", (it) => {
  it("accepts a newer release only when it keeps the revision of its version and extends the migrations", () => {
    const { release, digest } = signedRelease()
    const next = { ...release, version: "1.1.0" }
    assert.match(upgradeProblem(next, release) ?? "", /Older/)
    assert.match(upgradeProblem(release, { ...release, revision: "b".repeat(40) }) ?? "", /changed/)
    assert.match(upgradeProblem(release, { ...next, migrations: [] }) ?? "", /diverges/)
    assert.strictEqual(
      upgradeProblem(release, { ...next, migrations: [...release.migrations, "new:" + digest] }),
      undefined
    )
  })

  it.effect("leaves the directory empty when a write fails part way", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const root = yield* scratch("init-fail-")
      // writeText renames a staged file onto its target, so failing that rename fails the vault write.
      const failing = Layer.succeed(FileSystem.FileSystem, {
        ...fs,
        rename: (from, to) => to.endsWith("secrets/vault") ? fs.rename(from, "/nonexistent/vault") : fs.rename(from, to)
      })

      yield* initialize(choices(publicPem()), root).pipe(
        Effect.provide(failing),
        expectFailure({ _tag: "HostStateInvalid" })
      )
      assert.deepStrictEqual(yield* fs.readDirectory(root), [])
    }))

  it.effect("tells the owner to deploy a directory that is initialized but not deployed", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* scratch("init-resume-")
      const pem = publicPem()

      yield* initialize(choices(pem), root)
      assert.isTrue(yield* fs.exists(path.join(root, "state/installation.json")))
      assert.isTrue((yield* fs.readDirectory(root)).every((entry) => !entry.startsWith(".init-")))

      const error = yield* initialize(choices(pem), root).pipe(expectFailure({ _tag: "HostPrecondition" }))
      assert.include(error.next, "envoyos deploy")
    }))

  // The CLI starts cold in child processes while the other tests run beside it, so 5 s is too tight.
  it.effect(
    "keeps the configuration after a failed first deploy and points the owner at deploy",
    () =>
      Effect.gen(function*() {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const root = yield* scratch("install-")
        const cwd = path.join(root, "host")
        const bin = path.resolve(root, "bin")
        const { privateKey, publicKey, release: published } = signedRelease()
        yield* fs.writeFileString(path.join(root, "publisher.pem"), publicKey)
        yield* fs.makeDirectory(cwd)
        yield* fs.makeDirectory(bin)
        // Docker answers every call except starting the stack, which fails as it does when TCP 443 is taken.
        yield* fs.writeFileString(
          path.join(bin, "docker"),
          "#!/bin/sh\necho \"$*\" >> \"$(dirname \"$0\")/calls\"\n" +
            "case \" $* \" in *\" up \"*) echo 'Bind for 0.0.0.0:443 failed: port is already allocated' >&2; exit 1 ;; esac\n",
          { mode: 0o755 }
        )

        yield* fs.makeDirectory(path.join(root, "installer/infrastructure/portable"), { recursive: true })
        yield* fs.writeFileString(path.join(root, "installer/infrastructure/portable/compose.yaml"), "services: {}\n")
        const archive = path.join(root, "installer.tgz")
        assert.strictEqual(
          yield* spawner.exitCode(ChildProcess.make("tar", ["-czf", archive, "-C", path.join(root, "installer"), "."])),
          0
        )
        const installer = yield* fs.readFile(archive)

        let signed = ""
        const feed = createServer((request, response) => {
          if (request.url === "/installer.tgz") return response.writeHead(200).end(installer)
          if (request.url === "/channels/stable.json") return response.writeHead(200).end(signed)
          response.writeHead(404).end()
        })
        yield* Effect.acquireRelease(
          Effect.promise<void>(() => new Promise((ready) => feed.listen(0, "127.0.0.1", ready))),
          () => Effect.sync(() => feed.close())
        )
        const address = feed.address()
        if (!address || typeof address === "string") return yield* Effect.die("Expected a local feed port")
        const origin = "http://127.0.0.1:" + address.port
        const release = {
          ...published,
          installer: { url: origin + "/installer.tgz", sha256: createHash("sha256").update(installer).digest("hex") }
        }
        signed = encodeRelease(release, privateKey)

        const inherited = yield* Config.String("PATH")
        const { entry } = yield* Cli
        const cli = (...args: Array<string>) =>
          Effect.scoped(Effect.gen(function*() {
            const child = yield* spawner.spawn(ChildProcess.make(process.execPath, [entry, ...args], {
              cwd,
              stdin: "ignore",
              env: { PATH: bin + ":" + inherited },
              extendEnv: true
            }))
            const [stderr, code] = yield* Effect.all([
              child.stderr.pipe(Stream.decodeText(), Stream.mkString),
              child.exitCode,
              child.stdout.pipe(Stream.runDrain)
            ], { concurrency: 3 })
            return { stderr, code }
          }))
        const install = cli(
          "install",
          "--non-interactive",
          "--key",
          "../publisher.pem",
          "--feed",
          origin + "/channels",
          "--domain",
          "example.org"
        )

        const first = yield* install
        assert.notStrictEqual(first.code, 0)
        assert.include(yield* fs.readFileString(path.join(bin, "calls")), " up ")
        assert.match(first.stderr.trim(), /run envoyos deploy\.$/)
        assert.isTrue(yield* fs.exists(path.join(cwd, ".env")))
        assert.isTrue(yield* fs.exists(path.join(cwd, "state/installation.json")))
        assert.isFalse(yield* fs.exists(path.join(cwd, "state.json")))

        const environment = yield* fs.readFileString(path.join(cwd, ".env"))
        const second = yield* install
        assert.notStrictEqual(second.code, 0)
        assert.include(second.stderr, "initialized but not deployed")
        assert.include(second.stderr, "envoyos deploy")
        assert.strictEqual(yield* fs.readFileString(path.join(cwd, ".env")), environment)

        // Port 443 is free again.
        yield* fs.writeFileString(path.join(bin, "docker"), "#!/bin/sh\n", { mode: 0o755 })
        assert.strictEqual((yield* cli("deploy")).code, 0)
        assert.isTrue(yield* fs.exists(path.join(cwd, "state.json")))
      }),
    30_000
  )
})
