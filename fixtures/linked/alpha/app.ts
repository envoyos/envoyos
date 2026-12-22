/**
 * Linked Alpha, the provider of the cross-app reference fixtures. It provides note operations to other apps, resolves
 * references to its notes, lists the records that link to them, publishes `note.updated` and handles open, share and
 * capture intents.
 * @stability unstable
 * @since 0.0.1
 */
import { Application } from "@envoyos/sdk/Application"

import { alpha, captureNote, createNote, getNote } from "./shared/Notes.ts"

/**
 * The Linked Alpha declaration.
 * @stability unstable
 * @category applications
 * @since 0.0.1
 */
export const application = Application.make({
  id: alpha,
  name: "Linked Alpha",
  profile: "background",
  version: "0.0.1",
  description: "Notes other apps create, read and link to.",
  surfaces: ["web", "api", "worker"],
  capabilities: { required: ["jobs.run", "events.publish", "search.index", "links.read"], optional: [] },
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
  resources: [{ name: "note", label: "Note", resolve: true }],
  events: [{ name: "note.updated", version: 1, resource: "note", fields: ["title"] }],
  jobs: [createNote.job, getNote.job, captureNote.job],
  provides: [createNote.provided, getNote.provided, captureNote.provided],
  handles: [
    {
      id: "open-note",
      action: "open",
      title: "Open in Linked Alpha",
      accepts: { kinds: ["linked-alpha/note"] },
      path: "/"
    },
    {
      id: "share-text",
      action: "share",
      title: "Save as a note",
      accepts: { text: true },
      operation: { name: captureNote.provided.name, version: captureNote.provided.version }
    },
    {
      id: "capture-text",
      action: "capture",
      title: "Save as a note",
      accepts: { text: true },
      operation: { name: captureNote.provided.name, version: captureNote.provided.version }
    }
  ]
})
