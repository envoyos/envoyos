/**
 * A provider app with every contract shape the generator handles: two versions of one operation, the older one
 * deprecated, a write that always asks the owner, a shared definition and an operation hidden from other apps.
 */
import { Application } from "@envoyos/sdk/Application"
import { make } from "@envoyos/sdk/Operations"
import { Schema } from "effect"

const job = (name: string) => ({ name, version: 1, timeout: 10000, attempts: 1, concurrency: 1 })

const Tag = Schema.Struct({ id: Schema.String, label: Schema.NonEmptyString }).annotate({ identifier: "Tag" })

const created = Schema.Struct({ id: Schema.String })

const operations = [
  make({
    name: "create",
    version: 1,
    title: "Create a note",
    description: "Create a note with a title.",
    risk: "write",
    audiences: ["apps"],
    deprecated: { message: "Use create v2, which takes tags.", replacement: { name: "create", version: 2 } },
    input: Schema.Struct({ title: Schema.NonEmptyString.check(Schema.isMaxLength(200)) }),
    output: created,
    job: job("note.create.v1")
  }),
  make({
    name: "create",
    version: 2,
    title: "Create a tagged note",
    description: "Create a note with a title and tags.",
    risk: "write",
    approval: "always",
    audiences: ["apps"],
    input: Schema.Struct({
      title: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
      tags: Schema.optionalKey(Schema.Array(Tag)),
      pinned: Schema.Boolean
    }),
    output: created,
    job: job("note.create")
  }),
  make({
    name: "get",
    version: 1,
    title: "Read a note",
    description: "Read one note by its ID.",
    risk: "read",
    audiences: ["apps"],
    input: Schema.Struct({ id: Schema.String }),
    output: Schema.Struct({ id: Schema.String, title: Schema.String, tags: Schema.Array(Tag), updated: Schema.Int }),
    job: job("note.get")
  }),
  make({
    name: "export_all",
    version: 1,
    title: "Export notes",
    description: "Export every note for the owner's agents.",
    risk: "read",
    audiences: ["agents"],
    input: Schema.Struct({ since: Schema.optionalKey(Schema.Int) }),
    output: Schema.Struct({ count: Schema.Int }),
    job: job("note.export")
  })
]

/**
 * The provider's manifest, as `envoyos app build` writes it to `dist/manifest.json`.
 */
export const provider = Application.make({
  id: "notes",
  name: "Notes",
  description: "Private notes",
  version: "1.2.0",
  profile: "background",
  surfaces: ["api", "worker"],
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 1, requiresIssuer: true },
  capabilities: { required: ["jobs.run"], optional: [] },
  jobs: operations.map((operation) => operation.job),
  provides: operations.map((operation) => operation.provided)
})
