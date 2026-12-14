/**
 * Local activity examples.
 * @stability unstable
 * @since 0.0.1
 */
import { AsyncResult, Atom } from "effect/reactivity"
import type { homeAtom } from "../atoms/home.ts"

/**
 * Local previews have no session or network dependency.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const example: typeof homeAtom = Atom.make(AsyncResult.success({
  apps: [{ id: "journal", name: "Journal", host: "journal.example.com" }],
  inbox: [{ id: "notice-0", app: "system", updated: Date.now(), title: "Account sync failed", status: "Unread" }],
  approvals: [],
  runs: [{ id: "run-8241", app: "system", updated: Date.now(), title: "Sync account", status: "Failed" }],
  machines: [{ id: "worker-1", name: "vps-primary", draining: false, heartbeat: Date.now() }]
}))
