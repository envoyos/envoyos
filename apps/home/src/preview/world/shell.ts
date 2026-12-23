/**
 * The shell slice: the records Home's search finds, the operations the palette runs, and the events the activity
 * timeline lists. Only Journal has them in the cast.
 * @stability unstable
 * @since 0.0.1
 */
import type { HomeOperation } from "@envoyos/api/Operations"

import type { Cast } from "../cast.ts"

/**
 * One record an app indexed for search. Reference chips resolve to it, by app, kind and id.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewRecord {
  readonly app: string
  readonly kind: string
  readonly id: string
  readonly title: string
  readonly snippet: string
  readonly link: string
  /** What the owner may do with it, as its provider answers. `write` when absent. */
  readonly access?: "read" | "write" | "none" | undefined
  /** Known only from the search index, as Core answers when the provider no longer resolves it. */
  readonly stale?: true | undefined
}

/**
 * One event an app published about one of its records. Times are Unix milliseconds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PreviewEvent {
  readonly id: string
  readonly app: string
  readonly topic: string
  readonly kind: string
  readonly record: string
  readonly occurred: number
}

/**
 * The shell slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Shell {
  readonly records: ReadonlyArray<PreviewRecord>
  readonly operations: ReadonlyArray<HomeOperation>
  readonly events: ReadonlyArray<PreviewEvent>
}

/**
 * The record the browser journeys search for.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const lisbon = "Lisbon trip notes"

const minute = 60_000

/**
 * The shell of `cast`: two Journal entries and one only the search index still knows, an operation with no input and one with a title, and the entries' events.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeShell = (cast: Cast, now: number): Shell => {
  if (!cast.apps.some((app) => app.id === "journal")) return { records: [], operations: [], events: [] }

  const entry = (id: string, title: string, snippet: string): PreviewRecord => ({
    app: "journal",
    kind: "entry",
    id,
    title,
    snippet,
    link: "https://journal.example.com/entries/" + id
  })
  const operation = { app: "journal", appName: "Journal", version: 1, risk: "write" } as const

  return {
    records: [
      entry("lisbon", lisbon, "Tram 28 before the crowds, then coffee at the miradouro."),
      entry("garden", "Garden plan", "Tomatoes along the south fence, herbs by the door."),
      { ...entry("winter", "Winter reading list", "Three novels and a field guide."), stale: true }
    ],
    operations: [
      { ...operation, name: "sync", title: "Sync notebooks", description: "Pull every notebook from your devices." },
      {
        ...operation,
        name: "entry",
        title: "New entry",
        description: "Start an entry with a title.",
        field: { name: "title", label: "Title", required: true, maxLength: 200 }
      }
    ],
    events: [
      {
        id: "00000000-0000-4000-8000-000000000601",
        app: "journal",
        topic: "entry.updated",
        kind: "entry",
        record: "garden",
        occurred: now - 12 * minute
      },
      {
        id: "00000000-0000-4000-8000-000000000602",
        app: "journal",
        topic: "entry.created",
        kind: "entry",
        record: "lisbon",
        occurred: now - 90 * minute
      },
      {
        id: "00000000-0000-4000-8000-000000000603",
        app: "journal",
        topic: "entry.updated",
        kind: "entry",
        record: "winter",
        occurred: now - 300 * minute
      }
    ]
  }
}
