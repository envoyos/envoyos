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
