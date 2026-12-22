/**
 * `manifest-schema` writes `packages/sdk/manifest.schema.json` from the SDK `Manifest`, the snapshot the API freeze
 * compares. `manifest-schema --check` fails when the checked-in snapshot differs.
 * @stability unstable
 * @since 0.0.1
 */
import { Manifest } from "@envoyos/sdk/Manifest"
import { Console, Effect, FileSystem, Schema } from "effect"
import { Command, Flag } from "effect/cli"

import { GeneratedStale } from "../web/GeneratedStale.ts"

const file = "packages/sdk/manifest.schema.json"

/**
 * The draft 2020-12 document for `Manifest`, with its definitions under `$defs`, as checked-in JSON text.
 * Cross-field rules are filters, which JSON Schema cannot express, so the document describes the shape only.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export function manifestSchema() {
  const { schema, definitions } = Schema.toJsonSchemaDocument(Manifest)
  const document = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    ...schema,
    ...(Object.keys(definitions).length ? { $defs: definitions } : {})
  }

  return JSON.stringify(document, null, 2) + "\n"
}

/**
 * Writes the manifest schema snapshot, or with `--check` fails when it is out of date.
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const manifestSchemaCommand = Command.make("manifest-schema", {
  check: Flag.Boolean("check").pipe(
    Flag.withDescription("Fail when the snapshot is out of date instead of writing it"),
    Flag.withDefault(false)
  )
}, ({ check }) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const expected = manifestSchema()
    const current = (yield* fs.exists(file)) ? yield* fs.readFileString(file) : ""

    if (current === expected) return yield* Console.log("The manifest schema is current")
    if (check) {
      return yield* new GeneratedStale({
        message: file + " differs from the SDK Manifest. Run pnpm manifest:schema.",
        files: [file]
      })
    }

    yield* fs.writeFileString(file, expected)
    yield* Console.log("Wrote " + file)
  }))
