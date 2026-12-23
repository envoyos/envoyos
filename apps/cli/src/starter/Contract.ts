/**
 * `envoyos app contract`: generate typed Effect schemas and a `Contract` for the operations another application
 * provides, from its signed release or its built manifest, and check that a committed file is current.
 * @stability unstable
 * @since 0.0.1
 */
import { SignedRelease, verify } from "@envoyos/applications/Release"
import { Manifest } from "@envoyos/sdk/Manifest"
import { contractDigest, type Provided } from "@envoyos/sdk/Operations"
import { Codegen, Console, Effect, FileSystem, JsonSchema, Path, Schema, SchemaRepresentation } from "effect"
import { Digest } from "effect/crypto"
import { HttpClient } from "effect/http"

import { CliPrecondition, CliUnavailable, CliUsage } from "../Failure.ts"

// The host refuses a signed release file over this size (`apps/host/src/AppRelease.ts`).
const fileLimit = 150000

const pascal = (name: string) => name.replace(/(^|_)([a-z0-9])/g, (_, __, letter: string) => letter.toUpperCase())

const doc = (lines: ReadonlyArray<string>, indent = "") =>
  [
    indent + "/**",
    ...lines.map((line) => indent + " * " + line.replaceAll("*/", "*\\/")),
    indent + " */"
  ].join("\n")

const tags = (category: string) => ["@stability unstable", "@category " + category, "@since 0.0.1"]

// Each operation's `$defs` get its own prefix, so two operations that both define `Tag` never collide and adding an
// operation never renames the declarations of another.
const prefixed = (schema: Schema.JsonObject, prefix: string): Schema.JsonObject => {
  const definitions = schema["$defs"]
  if (definitions === null || typeof definitions !== "object" || Array.isArray(definitions)) return schema

  const escape = (token: string) => token.replaceAll("~", "~0").replaceAll("/", "~1")
  const unescape = (token: string) => token.replaceAll("~1", "/").replaceAll("~0", "~")
  const rename = (value: Schema.Json): Schema.Json => {
    if (Array.isArray(value)) return value.map(rename)
    if (value === null || typeof value !== "object") return value

    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (key !== "$ref" || typeof item !== "string" || !item.startsWith("#/$defs/")) return [key, rename(item)]

        const [token = "", ...rest] = item.slice("#/$defs/".length).split("/")
        return [key, ["#/$defs/" + escape(prefix + unescape(token)), ...rest].join("/")]
      })
    )
  }
  const renamed = rename(schema) as Schema.JsonObject
  const entries = Object.entries(definitions).map(([key, item]) => [prefix + key, item])

  return { ...renamed, $defs: Object.fromEntries(entries) }
}

/**
 * The source text of `src/contracts/<app>.gen.ts` and the contract digest of each operation version in it, for every
 * operation version `manifest` provides to other apps, in name and version order. The same manifest always yields the
 * same bytes. Fails naming the operation when a schema
 * has no Effect equivalent, so no field silently becomes `unknown`.
 * @internal
 */
export const generate = Effect.fn("Contract.generate")(function*(manifest: Manifest) {
  const provided = (manifest.provides ?? [])
    .filter((operation) => operation.audiences.includes("apps"))
    .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : left.version - right.version)

  if (!provided.length) {
    return yield* new CliPrecondition({
      message: manifest.id + " provides no operations to other apps.",
      next: "Ask its publisher to provide operations with the apps audience."
    })
  }

  const module = new Codegen.Module(["contract"])
  const comments = new Map<string, ReadonlyArray<string>>()
  const entries: Array<{ readonly operation: Provided; readonly digest: string; readonly prefix: string }> = []

  for (const operation of provided) {
    const job = manifest.jobs?.find((item) => item.name === operation.job)
    if (!job) {
      return yield* new CliPrecondition({
        message: manifest.id + " provides " + operation.name + " without its job.",
        next: "Generate from a release that passes the manifest checks."
      })
    }

    const prefix = pascal(operation.name) + "V" + operation.version
    const label = manifest.id + " " + operation.name + " v" + operation.version
    const deprecated = operation.deprecated ? ["@deprecated " + operation.deprecated.message] : []

    for (const [side, schema] of [["Input", job.input], ["Output", job.output]] as const) {
      const name = prefix + side
      const document = yield* Effect.try({
        try: () =>
          SchemaRepresentation.toRepresentation(
            SchemaRepresentation.fromJsonSchemaDocument(
              JsonSchema.fromSchemaDraft2020_12(prefixed(schema, name)),
              { patterns: "apply" }
            ).ast
          ),
        catch: (cause) =>
          new CliPrecondition({
            message: "Cannot generate the " + side.toLowerCase() + " schema of " + label + ". " +
              (cause instanceof Error ? cause.message : ""),
            next: "Ask the publisher to use schemas built with Effect Schema."
          })
      })

      module.addSchemas({ [name]: document.representation }, { references: document.references })
      comments.set(name, ["The " + side.toLowerCase() + " of " + label + ": " + operation.title + ".", ...deprecated])
      for (const definition of Object.keys(document.references)) {
        comments.set(definition, ["A definition in the " + side.toLowerCase() + " of " + label + ".", ...deprecated])
      }
    }

    entries.push({ operation, prefix, digest: yield* contractDigest(job, operation) })
  }

  const { declarations, imports } = module.finalize()
  const body = declarations.flatMap(({ binding, fragments }) =>
    fragments.map((fragment) => {
      if (!fragment.startsWith("export ")) return fragment

      const category = fragment.startsWith("export type ") ? "models" : "schemas"
      return doc([...comments.get(binding.preferredName) ?? [binding.preferredName + "."], ...tags(category)]) +
        "\n" + fragment
    })
  )

  const names = [...new Set(entries.map(({ operation }) => operation.name))]
  const operations = names.map((name) => {
    const versions = entries.filter(({ operation }) => operation.name === name).map(({ operation, digest, prefix }) => {
      const { version, risk, approval, deprecated } = operation
      const replacement = deprecated?.replacement
      const fields = [
        "name: " + JSON.stringify(name),
        "version: " + version,
        "risk: " + JSON.stringify(risk),
        ...approval ? ["approval: " + JSON.stringify(approval)] : [],
        "digest: " + JSON.stringify(digest),
        ...deprecated
          ? [
            "deprecated: { message: " + JSON.stringify(deprecated.message) +
            (replacement
              ? ", replacement: { name: " + JSON.stringify(replacement.name) + ", version: " + replacement.version +
                " }"
              : "") +
            " }"
          ]
          : [],
        "input: " + prefix + "Input",
        "output: " + prefix + "Output"
      ]

      return doc([operation.title + ".", ...deprecated ? ["@deprecated " + deprecated.message] : []], "      ") +
        "\n      v" + version + ": {\n" + fields.map((field) => "        " + field).join(",\n") + "\n      }"
    })

    return "    " + name + ": {\n" + versions.join(",\n") + "\n    }"
  })

  const header = doc([
    "The operations " + manifest.id + " provides to other apps, generated by `envoyos app contract " + manifest.id +
    "`.",
    "Do not edit it. Generate it again when the provider publishes a new version, and run `--check` in CI.",
    "@stability unstable",
    "@since 0.0.1"
  ])
  const contract = doc([
    "Every operation version " + manifest.id + " provides to other apps. Bind it to `Apps` with `client` from",
    "`@envoyos/sdk/Contracts`. `digest` identifies each version's contract, and `--check` fails when it changes.",
    ...tags("constants")
  ]) + "\nexport const contract = {\n  app: " + JSON.stringify(manifest.id) + ",\n  operations: {\n" +
    operations.join(",\n") + "\n  }\n} as const satisfies Contract"

  const source = [
    header,
    [...imports, "import type { Contract } from \"@envoyos/sdk/Contracts\""].join("\n"),
    ...body,
    contract
  ].join("\n\n") + "\n"

  return {
    source,
    digests: entries.map(({ operation, digest }) => ({ name: operation.name, version: operation.version, digest }))
  }
}, Effect.provide(Digest.layerWebCrypto))

const decode = Effect.fnUntraced(function*(text: string, from: string) {
  const value = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(text).pipe(
    Effect.mapError(() => new CliUsage({ message: from + " is not JSON." }))
  )

  if (Schema.is(SignedRelease)(value)) {
    const { release, publisher } = yield* verify(value).pipe(
      Effect.mapError(() =>
        new CliPrecondition({
          message: "The signed release " + from + " does not verify.",
          next: "Download the release again from its publisher."
        })
      )
    )

    return { manifest: release.manifest, publisher }
  }
  if (from.startsWith("https://")) {
    return yield* new CliUsage({ message: "A URL must name a signed release.json." })
  }

  const manifest = yield* Schema.decodeUnknownEffect(Manifest)(value, { onExcessProperty: "error" }).pipe(
    Effect.mapError(() =>
      new CliUsage({ message: from + " is neither a signed release nor a valid manifest from envoyos app build." })
    )
  )

  return { manifest, publisher: undefined }
})

const read = Effect.fnUntraced(function*(from: string) {
  if (/^https?:\/\//.test(from)) {
    if (!from.startsWith("https://")) return yield* new CliUsage({ message: "Download releases over HTTPS." })

    const unavailable = () => new CliUnavailable({ message: "Cannot download " + from + ".", url: from })
    // GitHub answers a release asset with a redirect to its storage host. Every hop stays on HTTPS, and the release
    // signature is verified after the download anyway.
    const client = HttpClient.followRedirects(
      HttpClient.transform(
        yield* HttpClient.HttpClient,
        (response, request) =>
          Effect.andThen(request.url.startsWith("https://") ? Effect.void : Effect.fail(unavailable()), response)
      ),
      5
    )
    const response = yield* client.get(from).pipe(Effect.timeout("15 seconds"), Effect.mapError(unavailable))
    if (response.status !== 200) return yield* unavailable()

    return yield* response.text.pipe(Effect.timeout("15 seconds"), Effect.mapError(unavailable))
  }

  const fs = yield* FileSystem.FileSystem
  const info = yield* fs.stat(from).pipe(Effect.mapError(() => new CliUsage({ message: "Cannot read " + from + "." })))
  if (info.type !== "File" || info.size > BigInt(fileLimit)) {
    return yield* new CliUsage({ message: "Name a release or manifest file under 150 kB." })
  }

  return yield* fs.readFileString(from).pipe(Effect.mapError(() => new CliUsage({ message: "Cannot read " + from })))
})

/**
 * Reads `from`, a signed `release.json` path or HTTPS URL or a manifest JSON path, checks it describes `app`, and
 * writes the generated contract to `out`. With `check`, compares instead and fails when `out` is missing or stale,
 * naming each operation version whose digest is not in the committed file.
 * @internal
 */
export const contract = Effect.fn("Contract.contract")(function*(options: {
  readonly app: string
  readonly from: string
  readonly out: string
  readonly check: boolean
}) {
  const { app, from, out, check } = options
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const text = yield* read(from)
  if (text.length > fileLimit) return yield* new CliUsage({ message: "Name a release or manifest under 150 kB." })

  const { manifest, publisher } = yield* decode(text, from)
  if (manifest.id !== app) {
    return yield* new CliUsage({ message: from + " describes " + manifest.id + ", not " + app + "." })
  }

  const { source, digests } = yield* generate(manifest)
  const regenerate = "Run envoyos app contract " + app + " --from " + from + " and review the diff."

  if (check) {
    const current = (yield* fs.exists(out)) ? yield* fs.readFileString(out) : undefined
    if (current === undefined) return yield* new CliPrecondition({ message: out + " is missing.", next: regenerate })
    if (current === source) return yield* Console.log(out + " is current.")

    const changed = digests
      .filter(({ digest }) => !current.includes("digest: \"" + digest + "\""))
      .map(({ name, version }) => app + " " + name + " v" + version)

    return yield* new CliPrecondition({
      message: changed.length
        ? "The contract of " + changed.join(", ") + " changed or is new in " + out + "."
        : out + " is out of date.",
      next: regenerate
    })
  }

  yield* fs.makeDirectory(path.dirname(out), { recursive: true }).pipe(
    Effect.andThen(fs.writeFileString(out, source)),
    Effect.mapError(() => new CliPrecondition({ message: "Cannot write " + out + ".", next: "Check the directory." }))
  )
  yield* Console.log(
    "Wrote " + out + " for " + app +
      (publisher ? ", signed by publisher " + publisher : ", from an unsigned manifest") +
      "."
  )
})
