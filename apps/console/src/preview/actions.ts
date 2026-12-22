/**
 * Apply simulated Console actions to the current preview.
 * @stability unstable
 * @since 0.0.1
 */
import { RetentionChange } from "@envoyos/api/Workspace"
import { configure } from "@envoyos/protocol/Agents"
import { configurationPlan, type ConfigurationRequest } from "@envoyos/protocol/HostProviders"
import { installation, releaseAction } from "@envoyos/protocol/Installation"
import { workerStatus } from "@envoyos/protocol/Workflows"
import { Conflict, Invalid } from "@envoyos/sdk/Errors"
import { Effect, Option, Schema } from "effect"

import type { PreviewAction, PreviewChange } from "../atoms/preview.ts"
import { samePolicy } from "../features/intelligence/model/spend.ts"
import type { DisplayRecord } from "../lib/displayRecord.ts"
import { rehearse } from "./world/automations.ts"
import type { createWorld } from "./world/console.ts"
import { domainPreview } from "./world/domains.ts"
import { hostDefaults, previewInstallationAction } from "./world/installed.ts"

// Each preview tab has its own world, so only a form read before the last save in this tab is stale.
function changeRetention(rows: Array<DisplayRecord>, row: DisplayRecord) {
  const [status] = rows
  const change = Schema.decodeUnknownOption(RetentionChange)(row)

  if (!status || Option.isNone(change)) return Effect.fail(new Invalid({}))
  if (change.value.revision !== status.revision) return Effect.fail(new Conflict({}))

  const revision = change.value.revision + 1
  rows[0] = { ...status, policy: change.value.policy, revision }

  return Effect.succeed({ revision })
}

/**
 * Simulate mutations against this tab’s records.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function previewActions({ fixtures, runs, workloads }: ReturnType<typeof createWorld>) {
  const files = [
    { id: "notes", label: "Notes", allowedOperations: ["google.drive.files.get", "google.drive.files.rename"] },
    { id: "report", label: "Report", allowedOperations: ["google.drive.files.get"] }
  ]
  return (action: PreviewAction) => ({ row }: Pick<PreviewChange, "row" | "value">) =>
    action === "changeRetention" ? changeRetention(fixtures.retention, row) : Effect.sync(() => {
      if (action === "retryStep" || action === "confirmStep" || action === "cancelWorkflow") {
        const run = runs.find((item) => item.id === row.id)
        if (!run || run.generation !== row.generation || run.status !== "reconciling") return

        run.generation++
        run.status = action === "cancelWorkflow" ? "cancelled" : "completed"
        if (run.status === "completed") run.progress = 100
        run.updated = Date.now()
        return
      }
      if (action === "changeRule") return rehearse(fixtures.automations[0], row)
      if (action === "simulateAccess" || action === "changeInstallation" || action === "inviteGuest") {
        return previewInstallationAction(fixtures, action, row)
      }
      if (action === "rebuild") {
        const progress = { phase: "complete", processed: 1496, failed: 0, updatedAt: Date.now() }
        fixtures.search = fixtures.search.map((item) =>
          item.name === "indexAgeMs"
            ? { ...item, value: 0 }
            : item.name === "rebuilds"
            ? { ...item, value: [progress, ...Array.isArray(item.value) ? item.value : []] }
            : item
        )
        return progress
      }
      if (action === "installationChange") {
        const status = Schema.decodeUnknownSync(installation)(fixtures.updates[0])
        const change = Schema.decodeUnknownSync(releaseAction)(row)

        if (change.action === "schedule") {
          const { version, zone, hour } = change
          fixtures.updates = [{
            ...status,
            scheduled: { version, zone, hour, paused: false },
            result: "Update scheduled."
          }]
        } else if (change.action === "cancel") {
          fixtures.updates = [{ ...status, scheduled: null, result: "Schedule cancelled." }]
        } else if (change.action === "apply") {
          fixtures.updates = [{
            ...status,
            available: null,
            rollback: { version: status.version, approval: "c".repeat(64), compatible: !status.migrations },
            version: change.version,
            migrations: 0,
            notes: "",
            result: "Update installed."
          }]
        } else if (change.action === "rollback") {
          const { rollback, ...previous } = status

          fixtures.updates = [{
            ...previous,
            available: status.version,
            approval: rollback?.approval,
            version: change.version,
            migrations: 0,
            notes: "",
            result: "Rolled back to " + change.version + "."
          }]
        } else {
          fixtures.updates = [{ ...status, checkedAt: Date.now(), result: "Checked for updates." }]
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
        const job = item?.schedules.find((job) => job.id === row.id)
        if (job) Object.assign(job, { paused: Boolean(row.paused), revision: job.revision + 1 })
        return
      }
      if (action === "quota") {
        const workload = workloads.find((item) => item.app === row.app)
        if (workload) workload.storage = { ...workload.storage, limit: Number(row.limit) }
        return
      }
      if (["saveToken", "connectPosthog", "connectGoogle", "connectWorkspace"].includes(action)) {
        const current = fixtures.accounts.find((item) => item.id === row.reconnect)
        if (current) Object.assign(current, { rotatedAt: Date.now(), state: "active", health: "healthy" })
        else {
          fixtures.accounts.unshift({
            provider: row.provider,
            label: row.label || "Workspace",
            id: crypto.randomUUID(),
            state: "active",
            health: "healthy",
            checked: Date.now()
          })
        }
        return
      }
      if (action === "discoverTargets") {
        const account = fixtures.accounts.find((item) => item.id === row.id)
        const provider = account?.provider
        if (provider === "openapi" && account) {
          return {
            targets: [{ id: account.origin, label: account.origin, allowedOperations: account.allowedOperations }],
            next: null
          }
        }
        if (provider === "google" && row.kind === "file") return { targets: files, next: null }
        return {
          targets: [{ id: row.kind === "account" ? "me" : "12345678", label: "Personal workspace" }],
          next: null
        }
      }
      if (action === "setupAccount") {
        return {
          id: row.status ?? crypto.randomUUID(),
          slot: row.slot ?? "inbox",
          state: "pending",
          expires: Date.now() + 900000,
          url: "/applications/journal?preview"
        }
      }
      if (action === "denySetup") return { id: row.id }
      if (action === "assignBinding") {
        const current = fixtures.bindings.find((item) =>
          item.app === row.app && item.slot === row.slot && item.environment === row.environment
        )
        const grant = {
          ...row,
          ...(row.kind === "server" &&
            { allowedOperations: fixtures.accounts.find((item) => item.id === row.connection)?.allowedOperations }),
          ...(row.kind === "file" && {
            allowedOperations: files.find((file) => file.id === row.target)?.allowedOperations
          }),
          id: current?.id ?? crypto.randomUUID(),
          active: true,
          status: "Active",
          revision: Number(current?.revision ?? 0) + 1,
          name: row.slot,
          access: Array.isArray(row.operations) ? row.operations.join(", ") : "",
          provider: fixtures.accounts.find((item) => item.id === row.connection)?.provider
        }
        fixtures.bindings = [grant, ...fixtures.bindings.filter((item) => item !== current)]
        return
      }
      if (action === "addWebhook") {
        fixtures.webhooks.unshift({
          id: crypto.randomUUID(),
          label: row.label,
          events: row.events,
          enabled: true,
          version: 1,
          destination: row.destination,
          connection: row.connection,
          app: row.app
        })
        return
      }
      if (action === "rotateWebhook" || action === "changeWebhook") {
        fixtures.webhooks = fixtures.webhooks.map((item) =>
          item.id === row.id
            ? {
              ...item,
              enabled: action === "changeWebhook" ? row.enabled === true : item.enabled,
              version: Number(item.version) + (action === "rotateWebhook" ? 1 : 0)
            }
            : item
        )
        return
      }
      if (action === "workerPolicy") {
        const policy = fixtures.queues.find((item) => item.app === row.id)
        if (policy) {
          Object.assign(policy, row, { revision: Number(row.revision) + 1 })
          const current = policy.dispatch
          if (Schema.is(workerStatus)(current)) {
            const reason = policy.state === "active"
              ? current.active >= Number(policy.concurrency)
                ? "capacity"
                : current.queued
                ? "queued"
                : current.active
                ? "running"
                : "idle"
              : policy.state

            Object.assign(policy, { dispatch: { ...current, reason } })
          }
        }

        return policy
      }
      if (action === "saveAgent" && Schema.is(configure)(row)) {
        const { app, definition, previous } = row
        const existing = fixtures.agents.find((item) => item.id === previous?.id)
        const agent = {
          id: previous?.id ?? crypto.randomUUID(),
          app,
          definition,
          name: definition.name,
          revision: (previous?.revision ?? 0) + 1,
          paused: fixtures.agents.some((item) => item.app === app && item.paused),
          globalPaused: fixtures.agents.some((item) => item.globalPaused)
        }

        if (existing) Object.assign(existing, agent)
        else fixtures.agents.push(agent)
        return
      }
      if (action === "revokeAgent") {
        fixtures.agents = fixtures.agents.filter((agent) => agent.id !== row.id)
        return
      }
      if (action === "pauseAgents") {
        fixtures.agents = fixtures.agents.map((agent) =>
          !row.app
            ? { ...agent, globalPaused: row.paused }
            : row.app === agent.app
            ? { ...agent, paused: row.paused }
            : agent
        )
        return
      }
      if (action === "settle") {
        const request = fixtures.usage.find((item) => item.id === row.id)
        const day = fixtures.usage.find((item) =>
          item.app === request?.app && item.role === request?.role &&
          item.day === Math.floor(Number(request?.started) / 86400000) * 86400000
        )
        if (day && request && request.cost === null) {
          Object.assign(day, {
            cost: Number(day.cost) + Number(row.cost),
            outstanding: Number(day.outstanding) - Number(request.reserved)
          })
          Object.assign(request, { cost: row.cost, state: "reconciled" })
        }
        return
      }
      if (action === "assignRole") {
        fixtures.models = fixtures.models.map((item) => {
          const prior = Array.isArray(item.roles) ? item.roles : []
          const roles = prior.filter((role) => role.app !== row.app || role.role !== row.role)
          if (item.name === row.profile) {
            roles.push({
              app: row.app,
              role: row.role,
              ...(typeof row.fallback === "string" && { fallback: row.fallback }),
              ...(row.allowExternal === true && { allowExternal: true }),
              ...(row.allowCrossProvider === true && { allowCrossProvider: true })
            })
          } else if (roles.length === prior.length) return item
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
      if (action === "testModel") {
        const tested = fixtures.models.find((item) => item.name === row.pinnedProfile)
        const embedding = Array.isArray(row.cases) && row.cases.some((item) => item?.input?.mode === "embedding")
        return {
          id: crypto.randomUUID(),
          created: Date.now(),
          app: String(row.app),
          report: [{
            profile: String(row.pinnedProfile ?? "preview"),
            name: "probe",
            duration: 420,
            success: true,
            request: crypto.randomUUID(),
            model: String(row.pinnedProfile ?? "preview"),
            revision: 1,
            schemaValid: null,
            accuracy: null,
            citations: null,
            cost: 0,
            tools: [],
            ...(embedding && typeof tested?.dimension === "number" && { dimension: tested.dimension })
          }]
        }
      }
      if (action === "checkTelegram") return { state: "unconfigured", checkedAt: Date.now() }

      if (action === "testNotification") {
        const id = crypto.randomUUID()

        fixtures.inbox.unshift({
          id,
          title: "Test notification",
          summary: "This sample stayed in your preview inbox.",
          app: "system",
          status: "Unread",
          updated: Date.now()
        })

        return { id }
      }

      if (action === "inviteTelegram") return { preview: true }
      if (action === "consentMcp") {
        if (row.deny) return { preview: true }
        const client = {
          ...row,
          id: crypto.randomUUID(),
          name: "Weekly review",
          section: "Clients",
          clientId: "envoyos-desktop",
          lastUsed: null,
          created: Date.now(),
          expires: Date.now() + 30 * 86400000,
          audience: "https://mcp.example.invalid/mcp",
          revoked: false
        }
        fixtures.mcp.unshift(client)
        return { preview: true }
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
        fixtures.settings = fixtures.settings.filter((item) => item.app !== row.app || item.category !== row.category)
        if (action === "quiet") {
          fixtures.settings.unshift({ app: row.app, category: row.category, preference: row.rule })
        }
        return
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
      if (action === "disableGuest") {
        for (const guest of fixtures.guests) if (guest.guest === row.guest) Object.assign(guest, { revoked: true })
        return
      }
      const changes: Record<string, DisplayRecord> = {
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
        unbind: { active: false, status: "Revoked" },
        confirm: { confirmed: true },
        narrow: { actions: row.actions, revision: Number(row.revision) + 1 },
        reset: { status: "Reset" },
        unpublish: { revoked: Date.now(), status: "Revoked" },
        disable: { disabled: Date.now(), status: "Disabled" },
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

/** @internal */
export function previewHostSettings(apps: ReadonlyArray<DisplayRecord>) {
  let previous = hostDefaults
  return {
    domain: domainPreview(apps),
    current: hostDefaults,
    apply({ edit, operation }: typeof ConfigurationRequest.Type) {
      const proposal = configurationPlan(this.current, edit)
      if (!proposal || edit.action === "provider" || edit.action === "reconcile") return

      const next = edit.action === "rollback" ? previous : edit.action === "services" ?
        { ...this.current, services: edit.settings } :
        { ...this.current, runtime: edit.settings }
      previous = this.current
      this.current = {
        ...next,
        revision: proposal.revision,
        history: [{ ...proposal, operation, at: Date.now() }, ...this.current.history ?? []].slice(0, 30)
      }

      return this.current
    }
  }
}
