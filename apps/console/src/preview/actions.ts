import { installation, releaseAction } from "@envoyos/protocol/Installation"
import { Effect, Schema } from "effect"
import { samePolicy } from "../features/intelligence/model/spend.ts"
import type { Change } from "../lib/actions.ts"
import type { Entry } from "../lib/records.ts"
import type { createWorld } from "./world/console.ts"
import { previewInstallationAction } from "./world/installed.ts"

/**
 * Simulate mutations against this tab’s records.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function previewActions({ fixtures, runs, workloads }: ReturnType<typeof createWorld>) {
  return (action: Change["action"]) => ({ row, value }: Pick<Change, "row" | "value">) => Effect.sync(() => {
    if (action === "simulateAccess" || action === "changeInstallation" || action === "inviteReader") {
      return previewInstallationAction(fixtures, action, row)
    }
    if (action === "activateIndex" || action === "rebuild") {
      const target = fixtures.search.find((item) =>
        item.name === (action === "activateIndex" ? "activeModel" : "rebuilds")
      )
      if (target) {
        Object.assign(target, {
          value: action === "activateIndex"
            ? String(row.value)
            : [{ model: row.value, phase: "complete", processed: 1496, failed: 0, updatedAt: Date.now() }]
        })
      }
      return
    }
    if (action === "installationChange") {
      const status = Schema.decodeUnknownSync(installation)(fixtures.updates[0])
      const change = Schema.decodeUnknownSync(releaseAction)(row)

      if (change.action === "apply") {
        fixtures.updates = [{
          ...status,
          available: null,
          version: change.version,
          migrations: 0,
          notes: "",
          result: "Update installed.",
          apps: [...status.apps, {
            id: "notes",
            name: "Notes",
            description: "Write and share Markdown notes.",
            enabled: false
          }]
        }]
      } else if (change.action === "check") {
        fixtures.updates = [{ ...status, checkedAt: Date.now(), result: "Checked for updates." }]
      } else {
        fixtures.updates = [{
          ...status,
          result: "App catalog updated.",
          apps: status.apps.map((app) => app.id === change.app ? { ...app, enabled: !app.enabled } : app)
        }]
      }
      return
    }
    if (action === "setCapability") {
      const item = workloads.find((entry) => entry.app === row.app)
      if (item) {
        item.blocked = row.blocked
          ? [...item.blocked, String(row.capability)]
          : item.blocked.filter((key) => key !== row.capability)
      }
      return
    }
    if (action === "setSchedule") {
      const item = workloads.find((item) => item.app === row.app)
      const job = item?.schedules.find((job) => job.name === row.name)
      if (job) job.paused = Boolean(row.paused)
      return
    }
    if (action === "quota") {
      const workload = workloads.find((item) => item.app === row.app)
      if (workload) workload.storage = { ...workload.storage, limit: Number(row.limit) }
      return
    }
    if (action === "assignRole") {
      fixtures.models = fixtures.models.map((item) => {
        const prior = Array.isArray(item.roles) ? item.roles : []
        const roles = prior.filter((role) => role.app !== row.app || role.role !== row.role)
        if (item.name === row.profile) roles.push({ app: row.app, role: row.role })
        else if (roles.length === prior.length) return item
        return { ...item, roles, revision: Number(item.revision ?? 0) + 1 }
      })
      return { saved: true }
    }
    if (action === "saveProfile") {
      fixtures.models = [
        { ...row, revision: Number(row.revision ?? 0) + 1 },
        ...fixtures.models.filter((item) => item.name !== row.name)
      ]
      return { saved: true }
    }
    if (action === "addConnection") {
      const id = crypto.randomUUID()
      fixtures.providers.push({ id, name: row.name, provider: row.provider, enabled: true })
      return { id }
    }
    if (action === "updateConnection") {
      fixtures.providers = fixtures.providers.map((item) =>
        item.id === row.id && typeof row.enabled === "boolean" ? { ...item, enabled: row.enabled } : item
      )
      return { id: row.id }
    }
    if (action === "testConnection") {
      return fixtures.models.filter((item) => item.provider === row.provider).map((item) => item.model)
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
    if (action === "budget") {
      const existing = fixtures.budgets.find((item) => samePolicy(item, row))
      fixtures.budgets = [
        { ...row, id: existing?.id ?? crypto.randomUUID() },
        ...fixtures.budgets.filter((item) => item !== existing)
      ]
      return
    }
    if (action === "removeBudget") {
      fixtures.budgets = fixtures.budgets.filter((item) => item.id !== row.id)
      return
    }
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

      trigger: { status: "Queued" }
    }
    Object.assign(item, changes[action] ?? { revoked: true })

    if (action === "revoke" && item.kind === "worker") {
      const worker = fixtures.machines.find((machine) => machine.id === item.id)
      if (worker) Object.assign(worker, { revoked: true, online: false })
    }
  })
}
