/**
 * Who and what each scenario has, by stable id. Every world slice reads the same cast, so the launcher, the feeds
 * and the account screens count the same apps, guests and records.
 * @stability unstable
 * @since 0.0.1
 */
import type { Desktop } from "@envoyos/sdk/Desktop"
import type { Handler } from "@envoyos/sdk/Intents"

import type { Scenario } from "./scenarios.ts"

/**
 * One installed app on the desktop.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastApp {
  readonly id: string
  readonly name: string
  readonly host: string
  readonly desktop?: typeof Desktop.Type | undefined
  /** What the app offers to open or receive from other apps through Home. */
  readonly handles?: ReadonlyArray<Handler> | undefined
}

/**
 * One guest of the household. `apps` are the apps the guest may open.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastGuest {
  readonly id: string
  readonly name: string
  readonly apps: ReadonlyArray<string>
}

/**
 * A scenario's people and records. `owner` is `null` on a fresh install, which opens first setup.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Cast {
  readonly owner: { readonly name: string; readonly username: string; readonly password: string } | null
  readonly guests: ReadonlyArray<CastGuest>
  readonly apps: ReadonlyArray<CastApp>
  readonly machines: number
  readonly notifications: number
  readonly runs: number
  readonly approvals: number
  readonly pairings: number
  readonly invitations: number
}

/**
 * The owner's account id in every scenario that has one.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const ownerId = "00000000-0000-4000-8000-000000000001"

/**
 * The id of the `n`th guest, counting from 1. Guests joining in preview take the next number.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const guestId = (n: number) => "00000000-0000-4000-8000-" + String(100 + n).padStart(12, "0")

const journal: CastApp = {
  id: "journal",
  name: "Journal",
  host: "journal.example.com",
  desktop: {
    shortcuts: [{ id: "favorites", name: "Favorites", path: "/favorites" }],
    commands: [{ id: "compose", name: "Write an entry", path: "/new" }],
    widgets: [
      {
        kind: "live",
        id: "goal",
        name: "Writing goal",
        path: "/today",
        provider: "goal",
        sizes: ["2x2", "2x1", "4x2", "4x4"],
        settings: [{ id: "notebook", label: "Notebook", options: ["Personal", "Travel"] }],
        actions: [{ id: "complete", label: "Wrote today", operation: "complete" }],
        layout: [
          { id: "pace", kind: "text", text: "350 of 500 words" },
          { id: "goal", kind: "progress", value: 70, text: "Daily goal", show: ["2x2", "4x2", "4x4"] },
          { id: "history", kind: "chart", points: [110, 400, 230, 220, 530, 340, 350], show: ["4x2", "4x4"] },
          { id: "done", kind: "checkbox", text: "Wrote today", action: "complete" }
        ]
      },
      { id: "daily", name: "Daily entry", text: "Open today’s journal", path: "/today" },
      {
        kind: "trend",
        id: "words",
        name: "Writing",
        path: "/stats",
        value: "3,240",
        caption: "Words this week",
        points: [140, 410, 210, 470, 330, 740, 940]
      },
      {
        kind: "shortcuts",
        id: "actions",
        name: "Quick links",
        path: "/",
        links: [
          { id: "new", name: "New entry", path: "/new" },
          { id: "favorites", name: "Favorites", path: "/favorites" }
        ]
      },
      {
        kind: "list",
        id: "notebooks",
        name: "Notebooks",
        path: "/notebooks",
        rows: [{ label: "Work", value: "18" }, { label: "Travel", value: "12" }, { label: "Ideas", value: "9" }]
      },
      { kind: "metric", id: "streak", name: "Streak", path: "/stats", value: "12 days", caption: "Writing streak" }
    ]
  }
}

const tide: CastApp = {
  id: "tide",
  name: "Tide",
  host: "tide.example.com",
  handles: [
    {
      id: "task",
      action: "share",
      title: "Add as a task",
      accepts: { text: true },
      operation: { name: "add_task", version: 1 }
    },
    {
      id: "inbox",
      action: "capture",
      title: "Capture to the inbox",
      accepts: { text: true },
      operation: { name: "capture", version: 1 }
    }
  ]
}

// Recipes saves shared text and opens Journal entries, so an intent can offer more than one app.
const recipes: CastApp = {
  id: "recipes",
  name: "Recipes",
  host: "recipes.example.com",
  handles: [
    {
      id: "save",
      action: "share",
      title: "Save as a recipe",
      accepts: { text: true },
      operation: { name: "save", version: 1 }
    },
    { id: "entry", action: "open", title: "Open in Recipes", accepts: { kinds: ["journal/entry"] }, path: "/from" }
  ]
}

const named = [
  recipes,
  ...["Photos", "Budget", "Garden", "Reading"].map((name): CastApp => ({
    id: name.toLowerCase(),
    name,
    host: name.toLowerCase() + ".example.com"
  }))
]

// Heavy rows are generated, so the scenario stays one line per kind of record.
const generated = Array.from({ length: 24 }, (_, index): CastApp => ({
  id: "worker-" + (index + 1),
  name: "Worker " + (index + 1),
  host: "worker-" + (index + 1) + ".example.com"
}))

const owner = { name: "Alex Morgan", username: "alex", password: "preview-password" }

/**
 * The cast of `scenario`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const castOf = (scenario: Scenario): Cast => {
  switch (scenario) {
    case "fresh":
      return {
        owner: null,
        guests: [],
        apps: [],
        machines: 0,
        notifications: 0,
        runs: 0,
        approvals: 0,
        pairings: 0,
        invitations: 0
      }
    case "owner":
      return {
        owner,
        guests: [],
        apps: [journal],
        machines: 1,
        notifications: 1,
        runs: 1,
        approvals: 0,
        pairings: 1,
        invitations: 1
      }
    case "household":
      return {
        owner,
        guests: [
          { id: guestId(1), name: "Sam", apps: ["journal", "recipes"] },
          { id: guestId(2), name: "Riley", apps: ["photos"] }
        ],
        apps: [journal, tide, ...named],
        machines: 2,
        notifications: 6,
        runs: 8,
        approvals: 2,
        pairings: 1,
        invitations: 2
      }
    case "heavy":
      return {
        owner,
        guests: [{ id: guestId(1), name: "Sam", apps: ["journal"] }],
        apps: [journal, tide, ...named, ...generated],
        machines: 6,
        notifications: 120,
        runs: 200,
        approvals: 15,
        pairings: 3,
        invitations: 4
      }
  }
}
