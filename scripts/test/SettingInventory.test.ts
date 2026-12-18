import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { brandingKeys } from "@envoyos/protocol/Branding"
import { Effect, FileSystem } from "effect"

it.effect("classifies installation, service and signed app settings before exposing new inputs", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const source = Effect.fnUntraced(function*(dir: string) {
      const names = yield* fs.readDirectory(dir, { recursive: true })
      const modules = yield* Effect.forEach(
        names.filter((name) => name.endsWith(".ts")),
        (name) => fs.readFileString(dir + "/" + name),
        { concurrency: 16 }
      )

      return modules.join("\n")
    })
    const rows = yield* fs.readFileString("docs/operations/settings-inventory.md")
    const inventory = new Set<string>()
    for (const line of rows.split("\n")) {
      if (!/^\| *(Identity|Boot|Derived|Public|Secret) *\|/.test(line)) continue
      const columns = line.split("|").slice(1, -1).map((cell) => cell.trim())
      assert.lengthOf(columns, 6)
      assert.isTrue(columns.every(Boolean))
      if (columns[0] === "Secret") assert.notStrictEqual(columns[4], "Public")
      for (const name of columns[5].split(/\s+/)) {
        const group = name.match(/^\{(.+)\}_\{(.+)\}$/)
        if (!group) inventory.add(name)
        else {
          for (const prefix of group[1].split(",")) {
            for (const suffix of group[2].split(",")) inventory.add(prefix + "_" + suffix)
          }
        }
      }
    }

    const keys = new Set(brandingKeys())
    const literals = (text: string, pattern: RegExp) => {
      for (const match of text.matchAll(pattern)) keys.add(match[1])
    }

    const host = (yield* Effect.forEach(
      ["Environment", "Installation", "Runtime"],
      (name) => fs.readFileString("scripts/host/" + name + ".ts")
    )).join("\n")
    const server = yield* source("apps/server/src")
    const core = []
    for (const name of yield* fs.readDirectory("core")) {
      const path = "core/" + name + "/src"
      if (yield* fs.exists(path)) core.push(yield* source(path))
    }

    literals(
      host + "\n" + (yield* source("apps/server/src/config")) + "\n" +
        (yield* fs.readFileString("core/database/src/DatabaseConfig.ts")),
      /(?:["']|(?:storage|values)\.|^ +)([A-Z][A-Z0-9_]+[A-Z0-9])(?=["']|: *| +(?:\?\?|!==|===))/gm
    )
    for (const path of [
      "infrastructure/providers.yaml",
      "infrastructure/portable/compose.yaml",
      "infrastructure/portable/valkey.yaml",
      "infrastructure/portable/edge.sh",
      "infrastructure/portable/Caddyfile",
      "infrastructure/portable/web.Dockerfile"
    ]) {
      literals(yield* fs.readFileString(path), /(?:^ +|\$\{?|^ENV )([A-Z][A-Z0-9_]+)(?=[:}\s]|$)/gm)
    }
    literals(
      [server, ...core, yield* source("packages/runtime/src")].join("\n").split("\n").filter((line) =>
        line.includes("Config.")
      )
        .join("\n"),
      /"([A-Z][A-Z0-9_]*[A-Z0-9])"/g
    )
    if (yield* fs.exists("../tide/server/src")) {
      literals(yield* source("../tide/server/src"), /"((?:TIDE|ENVOYOS)_[A-Z0-9_]+)"/g)
    }
    // HTTP methods, Dockerfile syntax, enum literals and suffixes of prefixed provider settings.
    for (const word of [
      "POST",
      "PRIVATE",
      "CMD",
      "EOF",
      "INFO",
      "GEOCODING",
      "IMAGE",
      "PDF",
      "SCAN",
      "ACCESS_KEY_ID",
      "SECRET_ACCESS_KEY",
      "PROVIDER",
      "ENDPOINT",
      "REGION",
      "BUCKET"
    ]) keys.delete(word)
    assert.deepStrictEqual([...keys].filter((key) => !inventory.has(key)).sort(), [])
  }).pipe(Effect.provide(NodeServices.layer)))
