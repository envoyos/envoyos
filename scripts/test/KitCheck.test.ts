import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Path, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createHash } from "node:crypto"

interface Entry {
  readonly name: string
  readonly content?: string
  readonly link?: string
}

// A hand-written ustar archive, so each test can hold entries that tar itself refuses to create.
const archive = (entries: ReadonlyArray<Entry>) =>
  Buffer.concat([
    ...entries.flatMap((entry) => {
      const body = Buffer.from(entry.content ?? "")
      const header = Buffer.alloc(512)
      const field = (value: string, offset: number, length: number) => header.write(value, offset, length, "utf8")

      field(entry.name, 0, 100)
      field("0000644\0", 100, 8)
      field("0000000\0", 108, 8)
      field("0000000\0", 116, 8)
      field(body.length.toString(8).padStart(11, "0") + "\0", 124, 12)
      field("00000000000\0", 136, 12)
      field("        ", 148, 8)
      field(entry.link === undefined ? "0" : "2", 156, 1)
      field(entry.link ?? "", 157, 100)
      field("ustar\u000000", 257, 8)

      const checksum = header.reduce((sum, byte) => sum + byte, 0)
      field(checksum.toString(8).padStart(6, "0") + "\0 ", 148, 8)

      return [header, body, Buffer.alloc((512 - (body.length % 512)) % 512)]
    }),
    Buffer.alloc(1024)
  ])

const vault = "vault key"

const valid: ReadonlyArray<Entry> = [
  { name: "kit-format", content: "1\n" },
  { name: "managed/evidence/generation", content: "generation" },
  { name: "managed/evidence/vault", content: createHash("sha256").update(vault).digest("hex") },
  { name: "server/vault", content: vault }
]

it.effect("refuses recovery kits with links, parent paths or files outside the key volumes", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "kit-check-" })
    const script = path.resolve("infrastructure/maintenance/check-kit.sh")

    const check = Effect.fnUntraced(function*(name: string, entries: ReadonlyArray<Entry>) {
      const file = path.join(directory, name + ".tar")
      yield* fs.writeFile(file, archive(entries))

      const handle = yield* spawner.spawn(ChildProcess.make("sh", [script, file]))
      const stderr = yield* handle.stderr.pipe(Stream.decodeText, Stream.mkString)

      return { code: yield* handle.exitCode, stderr }
    }, Effect.scoped)

    assert.deepStrictEqual(yield* check("valid", valid), { code: 0, stderr: "" })

    for (
      const [name, entry] of [
        ["link", { name: "managed/link", link: "/etc/shadow" }],
        ["parent", { name: "../x", content: "escape" }],
        ["nested parent", { name: "managed/../../x", content: "escape" }],
        ["outside", { name: "etc/passwd", content: "root" }]
      ] as const
    ) {
      const result = yield* check(name, [...valid, entry])

      assert.notStrictEqual(result.code, 0, name)
      assert.include(result.stderr, "Unexpected entry in recovery kit.", name)
    }

    for (const format of [[], [{ name: "kit-format", content: "2\n" }]]) {
      const result = yield* check("format", [...format, ...valid.slice(1)])

      assert.notStrictEqual(result.code, 0)
      assert.include(result.stderr, "Unsupported recovery kit format.")
    }
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
