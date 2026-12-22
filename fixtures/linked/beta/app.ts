/**
 * Linked Beta, the caller of the cross-app reference fixtures. It creates notes in Linked Alpha, shows them as
 * reference chips, indexes its links to them, receives each `note.updated` as a job and shares text through Home.
 * @stability unstable
 * @since 0.0.1
 */
import { Application } from "@envoyos/sdk/Application"
import { make } from "@envoyos/sdk/Jobs"
import { EventDelivery } from "@envoyos/sdk/Operations"
import { Schema } from "effect"

import { alpha } from "../alpha/shared/Notes.ts"

/**
 * The job each `note.updated` from Linked Alpha runs.
 * @stability unstable
 * @category jobs
 * @since 0.0.1
 */
export const noteSeen = make({
  name: "note.seen",
  version: 1,
  timeout: 30000,
  attempts: 5,
  concurrency: 2,
  input: EventDelivery,
  output: Schema.Struct({ event: Schema.String })
})

/**
 * The Linked Beta declaration.
 * @stability unstable
 * @category applications
 * @since 0.0.1
 */
export const application = Application.make({
  id: "linked-beta",
  name: "Linked Beta",
  profile: "background",
  version: "0.0.1",
  description: "Links to notes in Linked Alpha.",
  surfaces: ["web", "api", "worker"],
  capabilities: {
    required: ["jobs.run", "search.index", "intents.create"],
    optional: ["apps.call", "events.subscribe", "references.resolve"]
  },
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
  resources: [{ name: "link", label: "Link" }],
  jobs: [noteSeen],
  uses: [{
    app: alpha,
    purpose: "Create Linked Alpha notes, show them as links and follow their changes.",
    required: true,
    operations: [{ name: "create_note", version: 1 }, { name: "get_note", version: 1 }],
    events: [{ topic: "note.updated", version: 1, job: noteSeen.name }],
    references: true
  }]
})
