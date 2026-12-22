import { Change, History, Installed, Invite, Simulation } from "@envoyos/api/Installations"
import { type HostProviders, runtimeDefaults } from "@envoyos/protocol/HostProviders"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import type { Dashboard } from "../../features/observability/model/dashboard.ts"
import { installationRow } from "../../features/platform/model/installation.ts"
import type { DisplayRecord } from "../../lib/displayRecord.ts"

/** @internal */
export const hostDefaults: typeof HostProviders.Type = {
  revision: 0,
  r2: "environment",
  telegram: "environment",
  axiom: "environment",
  runtime: runtimeDefaults
}

/** @internal */
export const dashboards: Readonly<Record<string, Dashboard>> = {
  tide: [
    { name: "Account syncs", display: "counter", metric: "traces", operation: "Sync account" },
    { name: "Sync failures", display: "counter", metric: "failures", operation: "Sync account" },
    { name: "Archive runs", display: "counter", metric: "traces", operation: "Archive activity" },
    { name: "Account sync time", display: "chart", metric: "p95", operation: "Sync account" },
    { name: "Archive activity", display: "chart", metric: "traces", operation: "Archive activity" }
  ],
  drive: [
    { name: "Indexing jobs", display: "counter", metric: "traces", operation: "Index documents" },
    { name: "Checksum failures", display: "counter", metric: "failures", operation: "Verify checksums" },
    { name: "Indexing time", display: "chart", metric: "p50", operation: "Index documents" },
    { name: "Checksum checks", display: "chart", metric: "traces", operation: "Verify checksums" }
  ],
  photos: [{ name: "Thumbnail jobs", display: "chart", metric: "traces", operation: "Generate thumbnails" }],
  analytics: [{ name: "Project refresh time", display: "chart", metric: "p95", operation: "Refresh project metrics" }],
  journal: [{ name: "Entries saved", display: "counter", metric: "traces", operation: "Save entry" }]
}

/** @internal */
export function previewInstallations(now: number) {
  return ["Journal", "Library"].map((name, index) => {
    const slug = name.toLowerCase()
    const app: typeof Installed.Type = {
      id: InstallationId.make("b394fa28-c785-448d-a928-2069b6251a0" + index),
      slug,
      name,
      defaultName: name,
      nameLocked: index === 1,
      canEnable: index === 1,
      web: true,
      nameSource: index === 1 ? "operator" : "publisher",
      origin: "https://" + slug + ".example.com",
      version: "1.2.0",
      publisher: "Studio North",
      status: index === 0 ? "active" : "disabled",
      healthy: true,
      revision: 2,
      ...index === 0 &&
        {
          dashboard: dashboards.journal,
          connections: [{
            slot: "inbox",
            kind: "account",
            provider: "google",
            purpose: "Find unread messages for your journal.",
            required: false,
            multiple: false,
            scope: "user" as const,
            operations: ["google.gmail.messages.list"]
          }]
        },
      grants: index === 0
        ? [
          "storage.objects.read",
          "search.documents.write",
          "connections.list",
          "connections.execute",
          "intelligence.use"
        ]
        : ["storage.objects.read"],
      guestAccess: { actions: ["notes.read", "notes.write"], tester: true },
      required: ["storage.objects.read"],
      optional: [
        "connections.list",
        "search.documents.write",
        "notifications.send",
        "connections.execute",
        "intelligence.use"
      ],
      lastUsed: now - 1850000
    }
    return {
      ...installationRow(app),
      audit: {
        retentionDays: 90,
        events: [{
          at: now - 1500000,
          actor: "Owner",
          action: index === 0 ? "grants" : "disable",
          target: slug,
          reason: index === 0 ? "Allowed search indexing" : "Paused by owner",
          outcome: "success",
          requestId: crypto.randomUUID(),
          digest: "sha256:" + "a".repeat(64),
          grants: app.grants,
          previousRevision: 1,
          revision: 2
        }]
      }
    }
  })
}

/** @internal */
export function previewInstallationAction(
  fixtures: { applications: Array<DisplayRecord>; guests: Array<DisplayRecord> },
  action: "simulateAccess" | "changeInstallation" | "inviteGuest",
  row: DisplayRecord
) {
  const index = fixtures.applications.findIndex((item) =>
    Schema.is(Installed)(item.installation) && item.installation.id === row.id
  )
  const app = Schema.decodeUnknownSync(Installed)(fixtures.applications[index]?.installation)
  if (action === "simulateAccess") {
    const { operation } = Schema.decodeUnknownSync(Simulation)(row)
    const allowed = app.status === "active" && app.grants.includes(operation)
    return {
      decision: allowed ? "allow" : "deny",
      source: "Installation policy",
      reason: app.status !== "active"
        ? "The installation is disabled."
        : allowed
        ? "The owner granted this operation."
        : "This operation is outside the current grants."
    }
  }
  if (action === "inviteGuest") {
    const { label, days, role, actions, workspace } = Schema.decodeUnknownSync(Invite)(row)
    const id = crypto.randomUUID()
    const expires = days ? Date.now() + days * 86400000 : ongoingAccess
    fixtures.guests.unshift({
      id,
      app: app.slug,
      name: label,
      role,
      actions,
      workspace: role === "tester" ? "test-" + id : workspace,
      revision: 1,
      confirmed: false,
      guest: null,
      demo: false,
      expires
    })
    return { id, invitation: "preview-only", redeemUntil: Date.now() + 86400000, expires }
  }
  const payload = Schema.decodeUnknownSync(Change)(row)
  if (payload.revision !== app.revision) throw new Error("Revision conflict")
  const history = Schema.decodeUnknownSync(History)(fixtures.applications[index]?.audit)
  const next: typeof Installed.Type = {
    ...app,
    revision: app.revision + 1,
    ...payload.action === "rename"
      ? { name: payload.name, nameSource: "owner" }
      : payload.action === "reset"
      ? { name: app.defaultName, nameSource: "publisher" }
      : payload.action === "grants"
      ? { grants: payload.grants }
      : payload.action === "disable"
      ? { status: "disabled", canEnable: true }
      : { status: "active", canEnable: false }
  }
  const audit = {
    ...history,
    events: [{
      at: Date.now(),
      actor: "Owner",
      action: payload.action,
      target: app.slug,
      reason: "Updated in Console",
      outcome: "success",
      requestId: crypto.randomUUID(),
      digest: history.events[0]?.digest ?? "",
      grants: next.grants,
      previousRevision: app.revision,
      revision: next.revision
    }, ...history.events]
  }
  fixtures.applications[index] = { ...installationRow(next), audit }
  return next
}
