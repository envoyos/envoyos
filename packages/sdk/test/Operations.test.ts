/**
 * Which provided and used operations a manifest accepts, and the contract identity Core compares on update.
 */
import { assert, describe, it } from "@effect/vitest"
import { Effect, JsonSchema, Schema, SchemaRepresentation } from "effect"
import { Digest } from "effect/crypto"

import { Application } from "../src/Application.ts"
import { Uuid } from "../src/Identifiers.ts"
import {
  CallTarget,
  callTarget,
  contractDigest,
  contractText,
  current,
  make,
  parseCallTarget
} from "../src/Operations.ts"
import { Snapshot, WidgetInput } from "../src/Widgets.ts"

const create = make({
  name: "create",
  version: 1,
  title: "Create a note",
  description: "Create a note with a title",
  risk: "write",
  audiences: ["apps", "mcp"],
  input: Schema.Struct({ title: Schema.String }),
  output: Schema.Struct({ id: Schema.String }),
  job: { name: "note.create", version: 1, timeout: 10000, attempts: 1, concurrency: 1 }
})

const notes = {
  id: "notes",
  name: "Notes",
  description: "Notes",
  version: "1.0.0",
  profile: "background",
  surfaces: ["api", "worker"],
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 1, requiresIssuer: true },
  capabilities: { required: ["jobs.run", "mcp.tools"], optional: [] },
  jobs: [create.job],
  provides: [create.provided]
} as const

describe("provides", () => {
  it("accepts an on-demand operation with its grants", () => {
    Application.make(notes)
  })

  it("rejects a provided operation whose job is periodic", () => {
    assert.throws(
      () => Application.make({ ...notes, jobs: [{ ...create.job, input: { type: "object" }, intervalMinutes: 5 }] }),
      /on-demand job/
    )
  })

  it("rejects a duplicate name and version", () => {
    assert.throws(
      () => Application.make({ ...notes, provides: [create.provided, { ...create.provided, title: "Again" }] }),
      /Provide each operation version once/
    )
  })

  it("rejects the mcp audience without mcp.tools", () => {
    assert.throws(
      () => Application.make({ ...notes, capabilities: { required: ["jobs.run"], optional: [] } }),
      /Declare the capability mcp.tools/
    )
  })

  it("rejects a data profile app that provides operations", () => {
    const { jobs: _, ...data } = notes

    assert.throws(
      () =>
        Application.make({
          ...data,
          profile: "data",
          surfaces: ["api"],
          capabilities: { required: ["mcp.tools"], optional: [] }
        }),
      /background profile to provide operations/
    )
  })

  it("rejects a widget provider that is not provided to Home", () => {
    const count = make({
      name: "count",
      version: 1,
      title: "Count notes",
      description: "Count today's notes",
      risk: "read",
      audiences: ["apps"],
      input: WidgetInput,
      output: Snapshot,
      job: { name: "note.count", version: 1, timeout: 10000, attempts: 1, concurrency: 1 }
    })
    const widget = {
      kind: "live",
      id: "today",
      name: "Today",
      path: "/",
      provider: "count",
      layout: [{ id: "total", kind: "text", text: "Notes" }]
    } as const
    const app = {
      ...notes,
      surfaces: ["web", "api", "worker"],
      jobs: [create.job, count.job],
      desktop: { widgets: [widget] }
    } as const

    Application.make({ ...app, provides: [create.provided, { ...count.provided, audiences: ["home"] }] })
    assert.throws(
      () => Application.make({ ...app, provides: [create.provided, count.provided] }),
      /Provide widget operation count to Home/
    )
  })
})

describe("uses", () => {
  const tide = {
    id: "tide",
    name: "Tide",
    description: "Posts",
    version: "1.0.0",
    profile: "data",
    surfaces: ["api"],
    database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
    capabilities: { required: ["apps.call"], optional: [] },
    uses: [{
      app: "notes",
      purpose: "Save drafts as notes",
      required: false,
      operations: [{ name: "create", version: 1 }]
    }]
  } as const

  it("rejects a use without its capability", () => {
    const files = { app: "drive", purpose: "Receive files", required: false, files: true } as const

    Application.make(tide)
    Application.make({ ...tide, capabilities: { required: ["storage.objects.write"], optional: [] }, uses: [files] })
    assert.throws(
      () => Application.make({ ...tide, capabilities: { required: [], optional: [] } }),
      /Declare the capability apps.call/
    )
    assert.throws(() => Application.make({ ...tide, uses: [files] }), /Declare the capability storage.objects.write/)
  })

  it("rejects an app that uses itself", () => {
    assert.throws(() => Application.make({ ...tide, uses: [{ ...tide.uses[0], app: "tide" }] }), /cannot use itself/)
  })
})

describe("make", () => {
  it("yields a job whose contract decodes back to a schema", () => {
    for (const contract of [create.job.input, create.job.output]) {
      const schema = SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(contract))

      assert.isTrue(Schema.is(schema)(contract === create.job.input ? { title: "Plan" } : { id: "note-1" }))
      assert.isFalse(Schema.is(schema)({}))
    }

    assert.strictEqual(create.provided.job, create.job.name)
  })

  it("takes schemas with patterns, such as branded ids, and leaves the patterns out of the contract", () => {
    const get = make({
      ...create.provided,
      name: "get",
      input: Schema.Struct({ id: Uuid }),
      output: Schema.Struct({ id: Uuid }),
      job: { name: "note.get", version: 1, timeout: 10000, attempts: 1, concurrency: 1 }
    })

    assert.notInclude(JSON.stringify(get.job.input), "pattern")
    assert.include(JSON.stringify(get.job.input), "\"format\":\"uuid\"")
  })
})

describe("current", () => {
  it("picks the highest version for the audience that is not deprecated", () => {
    const provides = [
      create.provided,
      { ...create.provided, version: 2 },
      { ...create.provided, version: 3, deprecated: { message: "Use version 2" } },
      { ...create.provided, version: 4, audiences: ["apps"] as const }
    ]

    assert.strictEqual(current(provides, "create", "mcp")?.version, 2)
    assert.isUndefined(current(provides, "missing", "mcp"))
  })
})

describe("CallTarget", () => {
  it("round trips a provider's operation version and refuses one past int32", () => {
    const target = callTarget("notes", { name: "create_note", version: 999999999 })

    assert.deepStrictEqual(parseCallTarget(Schema.decodeUnknownSync(CallTarget)(target)), {
      provider: "notes",
      name: "create_note",
      version: 999999999
    })
    assert.isFalse(Schema.is(CallTarget)("notes/create_note@" + 2 ** 31))
  })
})

describe("contractDigest", () => {
  const input = { type: "object", properties: { b: { type: "string" }, a: { type: "number" } } }
  const output = { type: "object" }
  const write = { risk: "write" } as const
  const digest = (job: { readonly input: Schema.JsonObject; readonly output: Schema.JsonObject }, operation: {
    readonly risk: "read" | "write"
    readonly approval?: "always"
  }) => contractDigest(job, operation).pipe(Effect.provide(Digest.layerWebCrypto))

  it.effect("hashes the version tag and the canonical JSON of the contract whatever the key order", () =>
    Effect.gen(function*() {
      const reordered = { properties: { a: { type: "number" }, b: { type: "string" } }, type: "object" }
      const text = "envoyos:contract:1:[{\"properties\":{\"a\":{\"type\":\"number\"},\"b\":{\"type\":\"string\"}},"
        + "\"type\":\"object\"},{\"type\":\"object\"},\"write\",null]"
      // Web Crypto keeps this browser-safe test independent of the Digest service under test.
      const bytes = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))
      const expected = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("")

      assert.strictEqual(contractText({ input, output }, write), text)
      assert.strictEqual(yield* digest({ input, output }, write), expected)
      assert.strictEqual(yield* digest({ input: reordered, output }, write), expected)
      assert.notStrictEqual(yield* digest({ input, output }, { risk: "read" }), expected)
    }))

  it.effect("ignores titles, descriptions and other annotations, but not a property named title", () =>
    Effect.gen(function*() {
      const annotated = (description: string) =>
        make({
          ...create.provided,
          title: description,
          description,
          input: Schema.Struct({ title: Schema.String.annotate({ description, examples: [description] }) }).annotate({
            title: description
          }),
          output: Schema.Struct({ id: Schema.String }).annotate({ description }),
          job: { name: "note.create", version: 1, timeout: 10000, attempts: 1, concurrency: 1 }
        })
      const before = annotated("Create a note")
      const after = annotated("Create a new note")
      const retyped = { ...before.job.input, properties: { title: { type: "number" } } }

      assert.strictEqual(yield* digest(after.job, after.provided), yield* digest(before.job, before.provided))
      assert.notStrictEqual(
        yield* digest({ ...before.job, input: retyped }, before.provided),
        yield* digest(before.job, before.provided)
      )
    }))

  it.effect("changes when the operation starts or stops asking the owner", () =>
    Effect.gen(function*() {
      assert.notStrictEqual(
        yield* digest({ input, output }, { risk: "write", approval: "always" }),
        yield* digest({ input, output }, write)
      )
    }))

  it.effect("keeps a published contract's digest", () =>
    Effect.gen(function*() {
      // A change to this value turns every granted link to `create@1` unavailable. Bump the contract tag instead.
      assert.strictEqual(
        yield* digest(create.job, create.provided),
        "9a2d95b0a314370e64328dcc042b649b0caf7b298d991254d2ca26c697498179"
      )
    }))
})
