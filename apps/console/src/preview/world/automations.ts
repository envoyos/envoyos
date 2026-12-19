/**
 * One private scan and an expiring owner decision. No provider traffic.
 * @stability unstable
 * @since 0.0.1
 */
import { Change, Inventory } from "@envoyos/protocol/Automation"
import { Schema } from "effect"

/** @internal */
export function automationWorld(now: number) {
  const source = crypto.randomUUID()
  const journal = crypto.randomUUID()
  const id = crypto.randomUUID()

  return {
    apps: [
      {
        id: source,
        name: "Drive",
        revision: 1,
        events: [
          { name: "storage.object.created", version: 1, resource: "file", fields: ["name", "mediaType"] },
          { name: "storage.object.created", version: 2, resource: "file", fields: ["name", "mediaType", "size"] }
        ],
        jobs: [],
        connections: [],
        collections: ["documents"],
        roles: ["summary"],
        grants: ["storage.processing.run", "intelligence.use"]
      },
      {
        id: journal,
        name: "Journal",
        revision: 1,
        events: [{ name: "journal.entry.created", version: 1, resource: "entry", fields: [] }],
        jobs: [{
          name: "entry.create",
          version: 1,
          input: {
            properties: { title: { type: "string" }, content: { type: "string" } },
            required: ["title", "content"]
          },
          output: { properties: { id: { type: "string" } } }
        }],
        connections: [],
        collections: [],
        roles: [],
        grants: ["events.receive"]
      }
    ],
    definitions: [{
      id,
      revision: 1,
      paused: false,
      definition: {
        source,
        name: "Import scanned documents",
        topic: "storage.object.created",
        version: 1,
        filter: { field: "event.mediaType", equals: "application/pdf" },
        daily: 25,
        maxCost: 0,
        steps: [
          { _tag: "scan", collection: "documents", consent: false },
          { _tag: "approval", minutes: 30 },
          { _tag: "ocr", collection: "documents", consent: false },
          {
            _tag: "job",
            app: journal,
            job: "entry.create",
            version: 1,
            mapping: { title: "event.name", content: "2.text" }
          },
          { _tag: "notify", title: "Document imported" }
        ]
      }
    }],
    recent: [{
      id: crypto.randomUUID(),
      event: crypto.randomUUID(),
      rule: id,
      revision: 1,
      step: 1,
      trace: "a".repeat(32),
      created: now - 65000,
      due: now + 1735000,
      state: "approval",
      cost: 0,
      history: [{ step: 0, outcome: "completed", at: now - 64500 }, { step: 1, outcome: "approval", at: now - 64000 }]
    }]
  } satisfies typeof Inventory.Type
}

/** @internal */
export function rehearse(world: unknown, row: unknown) {
  const current = Schema.decodeUnknownSync(Inventory)(world)
  const command = Schema.decodeUnknownSync(Change)(row)
  if (command._tag === "preview") return { steps: command.definition.steps.map((s) => s._tag) }
  if (command._tag === "save") {
    const id = command.id ?? crypto.randomUUID()
    Object.assign(world as object, {
      definitions: [
        { id, definition: command.definition, revision: command.revision + 1, paused: false },
        ...current.definitions.filter((r) => r.id !== id)
      ],
      recent: current.recent.map((r) =>
        r.rule === id && ["approval", "running", "queued", "waiting"].includes(r.state)
          ? { ...r, state: "superseded" }
          : r
      )
    })
    return { id }
  }
  if (command._tag === "pause") {
    Object.assign(world as object, {
      definitions: current.definitions.map((r) => r.id === command.id ? { ...r, paused: command.paused } : r)
    })
  }
  if (command._tag === "decide" || command._tag === "replay") {
    Object.assign(world as object, {
      recent: current.recent.map((r) =>
        r.id === command.id ? { ...r, state: command._tag === "decide" && !command.approve ? "rejected" : "queued" } : r
      )
    })
  }
  return { id: command.id }
}
