/**
 * Tests that kit recovery refuses links, parent paths and files outside the installation layout.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem, Layer, Path, Redacted } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import process from "node:process"

import { stageKit } from "../src/RecoverKit.ts"

interface Entry {
  readonly name: string
  readonly link?: string
}

// A hand-written ustar archive, so a kit can hold entries that tar itself refuses to create.
const archive = (entries: ReadonlyArray<Entry>) =>
  Buffer.concat([
    ...entries.map((entry) => {
      const header = Buffer.alloc(512)
      const field = (value: string, offset: number, length: number) => header.write(value, offset, length, "utf8")

      field(entry.name, 0, 100)
      field("0000644\0", 100, 8)
      field("0000000\0", 108, 8)
      field("0000000\0", 116, 8)
      field("00000000000\0", 124, 12)
      field("00000000000\0", 136, 12)
      field("        ", 148, 8)
      field(entry.link === undefined ? "0" : "2", 156, 1)
      field(entry.link ?? "", 157, 100)
      field("ustar\u000000", 257, 8)
      field(header.reduce((sum, byte) => sum + byte, 0).toString(8).padStart(6, "0") + "\0 ", 148, 8)

      return header
    }),
    Buffer.alloc(1024)
  ])

// Run the real kit reader script on this machine, with its container paths moved into a temporary directory.
const reader = `#!/bin/sh
set -eu
for arg; do
  case "$arg" in type=bind,src=*,dst=/out) out=\${arg#type=bind,src=}; out=\${out%,dst=/out} ;; esac
  script=$arg
done
tmp=$(mktemp -d "\${TMPDIR:-/tmp}/kit-reader.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
printf '%s\\n' "$script" | sed -e "s#/kit.age#$tmp/absent#g" -e "s#/tmp/#$tmp/#g" -e "s#/out#$out#g" >"$tmp/extract.sh"
sh -e "$tmp/extract.sh"
`

const fakeDocker = (script: string) =>
  Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function*() {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      return ChildProcessSpawner.make((command) =>
        spawner.spawn(
          command._tag === "StandardCommand" && command.command === "docker"
            ? ChildProcess.make(script, command.args, command.options)
            : command
        )
      )
    })
  ).pipe(Layer.provideMerge(NodeServices.layer))

it.effect("refuses a kit with a link, a parent path or a file outside the installation layout", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const directory = "research/scratchpad"

    yield* fs.makeDirectory(directory, { recursive: true })
    const tools = yield* fs.makeTempDirectoryScoped({ directory, prefix: "kit-reader-" })
    const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "recover-" })
    const docker = path.resolve(tools, "docker")
    yield* fs.writeFileString(docker, reader, { mode: 0o755 })
    yield* fs.makeDirectory(path.join(root, ".operation"))

    const cwd = process.cwd()
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
    const signed = { publisher: "", release: { images: { maintenance: "maintenance" } } } as unknown as Parameters<
      typeof stageKit
    >[1]

    for (
      const entries of [
        [{ name: "../escape" }],
        [{ name: "etc/passwd" }],
        [{ name: "state/link", link: "/etc/passwd" }]
      ]
    ) {
      yield* stageKit(Redacted.make(archive(entries)), signed).pipe(
        Effect.scoped,
        Effect.provide(fakeDocker(docker)),
        expectFailure({ _tag: "RecoveryRefused", reason: "Mismatch", message: "Unexpected entry in recovery kit." })
      )
      assert.deepStrictEqual(yield* fs.readDirectory("."), [".operation"])
      assert.deepStrictEqual(yield* fs.readDirectory(".operation"), [])
    }
    assert.isFalse(yield* fs.exists(path.join(root, "..", "escape")))

    // A kit that names no layout version is refused before anything is extracted.
    yield* stageKit(Redacted.make(archive([{ name: "state.json" }])), signed).pipe(
      Effect.scoped,
      Effect.provide(fakeDocker(docker)),
      expectFailure({
        _tag: "RecoveryRefused",
        message: "This recovery kit has an unsupported format. Use the CLI release that saved it."
      })
    )
    assert.deepStrictEqual(yield* fs.readDirectory(".operation"), [])
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
