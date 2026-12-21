/**
 * Resource contracts emitted by the application and optional fixture migrations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { LiveResource } from "@envoyos/sdk/Live"

/**
 * Routes stable references to live views and, where available, a search provider. Every event goes to `live`.
 * `search` adds the search projection, `webhooks` lets owner endpoints subscribe and `inbox` adds an owner inbox
 * entry. Event payloads omit row contents, including audit targets and credential metadata.
 *
 * The `events.routes` table holds the same rows for events that database triggers publish, and a database test keeps
 * the two equal.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const lifecycle = [
  { name: "agent.run.updated", resource: "agent", search: false, webhooks: true, inbox: false },
  { name: "notification.created", resource: "notification", search: false, webhooks: false, inbox: false },
  { name: "notification.updated", resource: "notification", search: false, webhooks: false, inbox: false },
  { name: "webhook.received", resource: "webhook", search: false, webhooks: true, inbox: false },
  { name: "connection.created", resource: "connection", search: false, webhooks: true, inbox: false },
  { name: "connection.updated", resource: "connection", search: false, webhooks: true, inbox: false },
  { name: "connection.disconnected", resource: "connection", search: false, webhooks: true, inbox: false },
  { name: "connection.health", resource: "connection", search: false, webhooks: true, inbox: false },
  { name: "binding.changed", resource: "binding", search: false, webhooks: true, inbox: false },
  { name: "integration.completed", resource: "integration", search: false, webhooks: true, inbox: false },
  { name: "integration.failed", resource: "integration", search: false, webhooks: true, inbox: true },
  { name: "integration.approval", resource: "integration", search: false, webhooks: true, inbox: true },
  { name: "sync.updated", resource: "sync", search: false, webhooks: true, inbox: false },

  { name: "widget.updated", resource: "widget", search: false, webhooks: true, inbox: false },
  { name: "application.enabled", resource: "application", search: false, webhooks: true, inbox: false },
  { name: "application.disabled", resource: "application", search: false, webhooks: true, inbox: false },
  { name: "identity.invitation.created", resource: "invitation", search: false, webhooks: false, inbox: false },
  { name: "identity.invitation.accepted", resource: "invitation", search: false, webhooks: false, inbox: false },
  { name: "identity.invitation.revoked", resource: "invitation", search: false, webhooks: false, inbox: false },
  { name: "identity.guest.granted", resource: "grant", search: false, webhooks: false, inbox: false },
  { name: "identity.guest.revoked", resource: "grant", search: false, webhooks: false, inbox: false },
  { name: "identity.device.paired", resource: "device", search: false, webhooks: false, inbox: false },
  { name: "identity.device.revoked", resource: "device", search: false, webhooks: false, inbox: false },
  { name: "sharing.link.created", resource: "share", search: false, webhooks: true, inbox: false },
  { name: "sharing.link.revoked", resource: "share", search: false, webhooks: true, inbox: false },
  { name: "sharing.publication.created", resource: "public-file", search: true, webhooks: true, inbox: false },
  { name: "sharing.publication.withdrawn", resource: "public-file", search: true, webhooks: true, inbox: false },
  { name: "storage.object.created", resource: "file", search: true, webhooks: true, inbox: false },
  { name: "storage.object.updated", resource: "file", search: true, webhooks: true, inbox: false },
  { name: "storage.object.deleted", resource: "file", search: true, webhooks: true, inbox: false },
  { name: "storage.upload.completed", resource: "upload", search: false, webhooks: true, inbox: false },
  { name: "storage.upload.failed", resource: "upload", search: false, webhooks: true, inbox: false },
  { name: "storage.upload.expired", resource: "upload", search: false, webhooks: true, inbox: false },
  { name: "storage.upload.aborted", resource: "upload", search: false, webhooks: true, inbox: false },
  { name: "workflow.run.created", resource: "run", search: false, webhooks: true, inbox: false },
  { name: "workflow.run.started", resource: "run", search: false, webhooks: true, inbox: false },
  { name: "workflow.run.updated", resource: "run", search: false, webhooks: true, inbox: false },
  { name: "workflow.run.completed", resource: "run", search: false, webhooks: true, inbox: false },
  { name: "workflow.run.failed", resource: "run", search: false, webhooks: true, inbox: true },
  { name: "workflow.run.cancelled", resource: "run", search: false, webhooks: true, inbox: false },
  { name: "workflow.run.timed_out", resource: "run", search: false, webhooks: true, inbox: false },
  { name: "workflow.approval.requested", resource: "approval", search: false, webhooks: true, inbox: true },
  { name: "workflow.approval.resolved", resource: "approval", search: false, webhooks: true, inbox: false },
  { name: "workflow.report.published", resource: "report", search: true, webhooks: true, inbox: false },
  { name: "workflow.report.withdrawn", resource: "report", search: true, webhooks: true, inbox: false },
  { name: "machine.paired", resource: "machine", search: false, webhooks: true, inbox: false },
  { name: "machine.online", resource: "machine", search: false, webhooks: true, inbox: false },
  { name: "machine.offline", resource: "machine", search: false, webhooks: true, inbox: false },
  { name: "machine.revoked", resource: "machine", search: false, webhooks: true, inbox: false },
  { name: "settings.updated", resource: "settings", search: false, webhooks: true, inbox: false },
  { name: "fixture.item.created", resource: "item", search: true, webhooks: true, inbox: false },
  { name: "fixture.item.updated", resource: "item", search: true, webhooks: true, inbox: false },
  { name: "fixture.item.deleted", resource: "item", search: true, webhooks: true, inbox: false },
  { name: "demo.resource.created", resource: "demo", search: true, webhooks: false, inbox: false },
  { name: "demo.resource.updated", resource: "demo", search: true, webhooks: false, inbox: false },
  { name: "demo.resource.deleted", resource: "demo", search: true, webhooks: false, inbox: false }
] as const satisfies ReadonlyArray<{
  readonly name: string
  readonly resource: LiveResource
  readonly search: boolean
  readonly webhooks: boolean
  readonly inbox: boolean
}>
