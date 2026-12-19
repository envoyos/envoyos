/**
 * Local activity examples.
 * @stability unstable
 * @since 0.0.1
 */
import { Cause } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import type { homeAtom } from "../atoms/home.ts"

/**
 * Local previews have no session or network dependency.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
const workspace: typeof homeAtom = Atom.make(AsyncResult.success({
  apps: [{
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
          provider: "journal.goal",
          sizes: ["2x2", "2x1", "4x2", "4x4"],
          settings: [{ id: "notebook", label: "Notebook", options: ["Personal", "Travel"] }],
          actions: [{ id: "complete", label: "Wrote today", job: "journal.complete" }],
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
      ] as const
    }
  }],
  inbox: [{ id: "notice-0", app: "system", updated: Date.now(), title: "Account sync failed", status: "Unread" }],
  approvals: [],
  runs: [{ id: "run-8241", app: "system", updated: Date.now(), title: "Sync account", status: "Failed" }],
  machines: [{ id: "worker-1", name: "vps-primary", draining: false, heartbeat: Date.now() }]
}))

const empty: typeof homeAtom = Atom.make(
  AsyncResult.success({ apps: [], inbox: [], approvals: [], runs: [], machines: [] })
)
const offline: typeof homeAtom = Atom.make(AsyncResult.failure<never>(Cause.empty))
const loading: typeof homeAtom = Atom.make(AsyncResult.initial(true))

/** @internal */
export function example(scenario: string) {
  if (scenario === "empty") return empty
  if (scenario === "offline") return offline
  if (scenario === "loading") return loading
  return workspace
}
