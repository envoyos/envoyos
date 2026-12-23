/**
 * The automation inventory: each installed app's events, provided operations and grants, the owner's rules and their recent runs.
 * A household with Drive and Journal has one rule that scans new PDFs, waits for the owner's approval, then files
 * them in the journal. No provider traffic.
 * @stability unstable
 * @since 0.0.1
 */
import type { Inventory } from "@envoyos/protocol/Automation"

import type { Cast, CastApp } from "../cast.ts"
import { previewId } from "../ids.ts"

type App = (typeof Inventory.Type)["apps"][number]

const inventoryApp = (app: CastApp): App => {
  const base = { id: app.slug, publisher: "preview", name: app.name, revision: 1, connections: [] }

  if (app.slug === "drive") {
    return {
      ...base,
      events: [
        { name: "storage.object.created", version: 1, resource: "file", fields: ["name", "mediaType"] },
        { name: "storage.object.created", version: 2, resource: "file", fields: ["name", "mediaType", "size"] }
      ],
      operations: [],
      collections: ["documents"],
      roles: ["summary"],
      grants: ["storage.processing.run", "intelligence.use"]
    }
  }

  if (app.slug === "journal") {
    return {
      ...base,
      events: [{ name: "journal.entry.created", version: 1, resource: "entry", fields: [] }],
      operations: [{
        name: "create_entry",
        version: 1,
        title: "Create entry",
        risk: "write",
        input: {
          properties: { title: { type: "string" }, content: { type: "string" } },
          required: ["title", "content"]
        },
        output: { properties: { id: { type: "string" } } }
      }, {
        name: "publish_entry",
        version: 1,
        title: "Publish entry",
        risk: "write",
        approval: "always",
        input: { properties: { id: { type: "string" } }, required: ["id"] },
        output: { properties: { url: { type: "string" } } }
      }],
      collections: [],
      roles: [],
      grants: ["jobs.run"]
    }
  }

  return { ...base, events: [], operations: [], collections: [], roles: [], grants: [] }
}

/**
 * The inventory of `cast` at `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const automationInventory = (cast: Cast, now: number): typeof Inventory.Type => {
  const apps = cast.platform.apps.slice(0, 5)
  const drive = apps.find((app) => app.slug === "drive")
  const journal = apps.find((app) => app.slug === "journal")

  if (!drive || !journal) return { apps: apps.map(inventoryApp), definitions: [], recent: [] }

  const rule = previewId("rule", 0)

  return {
    apps: apps.map(inventoryApp),
    definitions: [{
      id: rule,
      revision: 1,
      paused: false,
      definition: {
        source: drive.slug,
        name: "Import scanned documents",
        topic: "storage.object.created",
        version: 1,
        filter: { field: "event.mediaType", equals: "application/pdf" },
        daily: 25,
        maxCost: 0,
        steps: [
          { _tag: "scan", id: "scan", collection: "documents", consent: false },
          { _tag: "approval", id: "approve", minutes: 30 },
          { _tag: "ocr", id: "extract", collection: "documents", consent: false },
          {
            _tag: "operation",
            id: "file",
            app: journal.slug,
            operation: "create_entry",
            version: 1,
            mapping: { title: "event.name", content: "extract.text" }
          },
          { _tag: "notify", id: "notify", title: "Document imported" }
        ]
      }
    }],
    recent: [{
      id: previewId("automationRun", 0),
      event: previewId("event", 1),
      rule,
      revision: 1,
      step: 1,
      trace: "a".repeat(32),
      created: now - 65_000,
      due: now + 1_735_000,
      state: "approval",
      cost: 0,
      history: [{ step: 0, outcome: "completed", at: now - 64_500 }, { step: 1, outcome: "approval", at: now - 64_000 }]
    }]
  }
}
