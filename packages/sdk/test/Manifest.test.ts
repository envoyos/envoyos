/**
 * The frozen manifest wire: its version, its strict decoding, the path of each rule it breaks and its digest.
 */
import { assert, describe, it } from "@effect/vitest"
import { Mcp } from "@envoyos/sdk/Mcp"
import { Effect, Exit, Schema } from "effect"
import { Digest } from "effect/crypto"

import { Delivery } from "../src/Intents.ts"
import { make as job } from "../src/Jobs.ts"
import { decode, Manifest, manifestDigest } from "../src/Manifest.ts"
import { make } from "../src/Operations.ts"

const save = make({
  name: "save",
  version: 1,
  title: "Save a note",
  description: "Save shared text as a note",
  risk: "write",
  audiences: ["home"],
  input: Delivery,
  output: Schema.Struct({ id: Schema.String }),
  job: { name: "note.save", version: 1, timeout: 10000, attempts: 1, concurrency: 1 }
})

const notes = {
  format: 1,
  id: "notes",
  name: "Notes",
  description: "Notes",
  version: "1.0.0",
  profile: "background",
  surfaces: ["web", "api", "worker"],
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 1, requiresIssuer: true },
  capabilities: { required: ["jobs.run"], optional: [] },
  jobs: [save.job],
  provides: [save.provided],
  handles: [{
    id: "save",
    action: "share",
    title: "Save to Notes",
    accepts: { text: true },
    operation: { name: "save", version: 1 }
  }]
} as const

const failure = (value: unknown) => {
  const exit = Schema.decodeUnknownExit(Manifest)(value)

  return Exit.isFailure(exit) ? String(exit.cause) : "decoded"
}

describe("Manifest", () => {
  it("accepts a share handler whose job takes the SDK's delivery", () => {
    assert.strictEqual(failure(notes), "decoded")
  })

  it("reads an MCP block typed with the exported Mcp schema", () => {
    const mcp = Schema.decodeUnknownSync(Mcp)({
      resources: [{ name: "guide", description: "Guide", text: "Read me", mimeType: "text/plain" }]
    })

    assert.deepStrictEqual(Schema.decodeUnknownSync(Manifest.fields.mcp)(mcp), mcp)
  })

  it("requires a profile", () => {
    const { profile: _, ...legacy } = notes

    assert.include(failure(legacy), "[\"profile\"]")
  })

  it("names the item a rule refuses", () => {
    const other = { ...save.provided, name: "other", job: "note.missing" }

    assert.include(failure({ ...notes, provides: [save.provided, save.provided, other] }), "[\"provides\"][1]")
    assert.include(
      failure({ ...notes, provides: [save.provided, { ...save.provided, version: 2 }, other] }),
      "[\"provides\"][2][\"job\"]"
    )
    assert.include(failure({ ...notes, provides: [save.provided, { ...save.provided, version: 2 }, other] }), "other")
  })

  it("refuses a share handler whose job cannot take a delivery", () => {
    const strict = job({
      ...save.job,
      input: Schema.Struct({ title: Schema.String }),
      output: Schema.Struct({ id: Schema.String })
    })

    assert.include(failure({ ...notes, jobs: [strict] }), "[\"handles\"][0][\"operation\"]")
  })

  it("refuses an operation offered only to agents", () => {
    const agents = { ...save.provided, audiences: ["agents"] }

    assert.include(failure({ ...notes, handles: [], provides: [agents] }), "Offer save to apps too")
  })

  it("takes up to 128 jobs", () => {
    const jobs = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ ...save.job, name: "note.job" + index }))

    assert.strictEqual(failure({ ...notes, handles: [], provides: [], jobs: jobs(128) }), "decoded")
    assert.include(failure({ ...notes, handles: [], provides: [], jobs: jobs(129) }), "[\"jobs\"]")
  })

  it("speaks reference resolution protocol 1 only", () => {
    const resources = (resolve: number) => [{ name: "note", label: "Note", resolve }]

    assert.strictEqual(failure({ ...notes, resources: resources(1) }), "decoded")
    assert.include(failure({ ...notes, resources: resources(2) }), "[\"resources\"][0][\"resolve\"]")
  })
})

describe("decode", () => {
  it.effect("answers UnsupportedFormat for another format before reading the rest", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(decode({ format: 2, anything: true }))

      assert.deepStrictEqual(error._tag === "UnsupportedFormat" && error.supported, [1])
      assert.strictEqual((yield* decode(notes)).id, "notes")
    }))

  it.effect("refuses a key the format does not declare, and names it", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(decode({ ...notes, tools: [] }))

      assert.include(String(error), "[\"tools\"]")
    }))
})

describe("manifestDigest", () => {
  const site = {
    format: 1,
    id: "site",
    profile: "static",
    name: "Site",
    description: "A static site",
    version: "1.0.0",
    surfaces: ["web"],
    capabilities: { required: [], optional: [] }
  } as const

  it.effect("hashes the canonical JSON whatever the key order", () =>
    Effect.gen(function*() {
      const reordered = Object.fromEntries(Object.entries(notes).reverse()) as typeof notes

      assert.strictEqual(yield* manifestDigest(reordered), yield* manifestDigest(notes))
    }).pipe(Effect.provide(Digest.layerWebCrypto)))

  it.effect("keeps a signed manifest's digest", () =>
    Effect.gen(function*() {
      // A change to this value breaks every signed release descriptor.
      assert.strictEqual(
        yield* manifestDigest(site),
        "95fa49141a10b0fb63a29d67d35de065a29e37c0757174c7cf489e8b9178aaa3"
      )
    }).pipe(Effect.provide(Digest.layerWebCrypto)))
})
