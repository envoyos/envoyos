/**
 * `pnpm dev --link-all`: every declared use between local apps is granted, and nothing the installer or the platform
 * runs can reach the code that grants it.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { make as job } from "@envoyos/sdk/Jobs"
import { EventDelivery, make as operation } from "@envoyos/sdk/Operations"
import { Effect, Redacted, Schema } from "effect"

import { localApplication } from "../dev/Applications.ts"
import { grantStatements, localLinks } from "../dev/Links.ts"
import { reachedSources, readWorkspace } from "../Imports.ts"

const note = Schema.Struct({ id: Schema.String, title: Schema.String })
const create = operation({
  name: "create_note",
  version: 1,
  title: "Create a note",
  description: "Create a note with a title.",
  risk: "write",
  audiences: ["apps"],
  input: Schema.Struct({ title: Schema.String }),
  output: note,
  job: { name: "note.create", version: 1, timeout: 30000, attempts: 1, concurrency: 1 }
})

const base = {
  format: 1,
  version: "1.0.0",
  description: "A reference app.",
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
}

const provider = {
  ...base,
  id: "notes",
  name: "Notes",
  profile: "background",
  surfaces: ["web", "api", "worker"],
  capabilities: { required: ["jobs.run", "events.publish"], optional: [] },
  resources: [{ name: "note", label: "Note", resolve: true }],
  events: [{ name: "note.updated", version: 1, resource: "note", fields: ["title"] }],
  jobs: [create.job],
  provides: [create.provided]
}

const caller = {
  ...base,
  id: "tasks",
  name: "Tasks",
  profile: "background",
  surfaces: ["web", "api", "worker"],
  capabilities: { required: ["jobs.run"], optional: ["apps.call", "events.subscribe", "references.resolve"] },
  jobs: [
    job({
      name: "note.seen",
      version: 1,
      timeout: 30000,
      attempts: 3,
      concurrency: 1,
      input: EventDelivery,
      output: note
    })
  ],
  uses: [
    {
      app: "notes",
      purpose: "Attach notes to tasks.",
      required: false,
      operations: [{ name: "create_note", version: 1 }, { name: "archive_note", version: 1 }],
      events: [{ topic: "note.updated", version: 1, job: "note.seen" }],
      references: true
    },
    { app: "calendar", purpose: "Show due dates.", required: false, references: true }
  ]
}

const discover = (manifest: object) =>
  localApplication({
    root: "/apps/" + (manifest as { id: string }).id,
    tag: "local",
    image: "sha256:" + "a".repeat(64),
    port: "22000",
    vault: Redacted.make("test")
  }, JSON.stringify({ application: manifest }))

it.effect("grants each use another local app offers, with the capabilities it needs", () =>
  Effect.gen(function*() {
    const notes = yield* discover(provider)
    const tasks = yield* discover(caller)
    const { links, grants } = localLinks([notes, tasks])

    assert.deepStrictEqual(
      links.map(({ caller, provider, kind, name, version }) => [caller, provider, kind, name, version]),
      [
        [tasks.id, "notes", "operation", "create_note", 1],
        [tasks.id, "notes", "events", "note.updated", 1],
        [tasks.id, "notes", "references", "*", 0]
      ]
    )
    assert.match(links[0]!.contract ?? "", /^[a-f0-9]{64}$/)
    assert.isNull(links[1]!.contract)
    assert.deepStrictEqual(grants.get(tasks.id), ["apps.call", "events.subscribe", "jobs.run", "references.resolve"])
    assert.deepStrictEqual(grants.get(notes.id), ["events.publish", "jobs.run"])

    const sql = grantStatements(links)
    assert.include(sql, "'local'")
    assert.notInclude(sql, "calendar")
    assert.notInclude(sql, "archive_note")
  }))

it.effect("keeps --link-all out of every installer, platform and app code path", () =>
  Effect.gen(function*() {
    const { sources, packages } = yield* readWorkspace
    const entries = [...sources.keys()].filter((file) => /^(apps|core|packages|fixtures)\//.test(file))
    const reached = [...reachedSources(sources, packages, entries)]

    assert.deepStrictEqual(reached.filter((file) => file.startsWith("scripts/")), [])
  }).pipe(Effect.provide(NodeServices.layer)))
