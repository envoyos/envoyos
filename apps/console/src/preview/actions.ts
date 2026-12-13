import { Effect } from "effect"
import type { Change } from "../lib/actions.ts"
import type { Entry } from "../lib/records.ts"
import type { createWorld } from "./world/console.ts"

/**
 * Simulate mutations against this tab’s records.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function previewActions({ fixtures, runs }: ReturnType<typeof createWorld>) {
  return (action: Change["action"]) => ({ row, value }: Pick<Change, "row" | "value">) => Effect.sync(() => {
    if (action === "installModels" && Array.isArray(row.profiles)) {
      for (const profile of row.profiles) {
        const existing = fixtures.models.find((entry) => entry.name === profile.name)
        const updated = { ...profile, revision: (profile.revision ?? 0) + 1 }
        if (existing) Object.assign(existing, updated)
        else fixtures.models.push(updated)
      }

      return { saved: true }
    }
    if (action === "inviteTelegram") return { preview: true }
    if (action === "issueMcp") {
      const client = {
        ...row,
        id: crypto.randomUUID(),
        section: "Clients",
        audience: "https://mcp.example.invalid/mcp",
        revoked: false
      }
      fixtures.mcp.unshift(client)
      return { client, token: "preview-only" }
    }
    if (action === "previewReplay") return ["Search index"]
    const records = Object.values(fixtures).flat()
    const item = records.find((entry) => entry === row) ?? records.find((entry) => entry.id && entry.id === row.id)

    if (action === "readAll") fixtures.inbox.forEach((message) => Object.assign(message, { status: "Read" }))
    if (action === "budget") fixtures.budgets = [{ name: "Monthly limit", period: "month", limit: Number(value) }]
    if (action === "quiet" || action === "clear") {
      fixtures.settings = [{ name: "Quiet hours", preference: action === "quiet" ? value : "Off" }]
    }
    if (action === "trigger") {
      runs.unshift({
        ...runs[1]!,
        id: crypto.randomUUID(),
        job: String(row.job),
        status: "queued",
        updated: Date.now()
      })
    }
    if (!item) return
    const changes: Record<string, Entry> = {
      retry: { status: "completed", failure: null, updated: Date.now() },
      cancel: { status: "cancelled" },
      pause: { paused: true },
      resume: { paused: false },
      drain: { draining: true },
      enable: { draining: false },
      approve: { status: "Approved" },
      reject: { status: "Rejected" },
      read: { status: "Read" },
      test: { health: "Connected" },
      reconnect: { health: "Connected", state: "active" },
      disconnect: { state: "disconnected", health: "Disconnected" },
      unbind: { active: false },
      acknowledge: { acknowledged: Date.now() },
      resolve: { resolved: Date.now() },
      silence: { silencedUntil: Date.now() + 3600000 },
      confirm: { confirmed: true },
      reset: { status: "Reset" },
      disable: { disabled: true, status: "Disabled" },
      stop: { status: "Cancelled" },
      close: { closed: true, status: "Closed" },
      replay: { status: "Replayed" },
      rebuild: { status: "Rebuilt" },
      trigger: { status: "Queued" }
    }
    Object.assign(item, changes[action] ?? { revoked: true })

    if (action === "revoke" && item.kind === "worker") {
      const worker = fixtures.machines.find((machine) => machine.id === item.id)
      if (worker) Object.assign(worker, { revoked: true, online: false })
    }
  })
}
