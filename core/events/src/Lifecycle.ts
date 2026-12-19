/**
 * Resource contracts emitted by the application and optional fixture migrations.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Routes stable references to live views and, where available, a search provider.
 * Event payloads omit row contents, including audit targets and credential metadata.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const lifecycle = [
  { name: "agent.run.updated", resource: "agent", search: false },
  { name: "notification.created", resource: "notification", search: false },
  { name: "notification.updated", resource: "notification", search: false },
  { name: "webhook.received", resource: "webhook", search: false },
  { name: "connection.created", resource: "connection", search: false },
  { name: "connection.updated", resource: "connection", search: false },
  { name: "connection.disconnected", resource: "connection", search: false },
  { name: "connection.health", resource: "connection", search: false },
  { name: "binding.changed", resource: "binding", search: false },
  { name: "integration.completed", resource: "integration", search: false },
  { name: "integration.failed", resource: "integration", search: false },
  { name: "integration.approval", resource: "integration", search: false },
  { name: "sync.updated", resource: "sync", search: false },

  { name: "widget.updated", resource: "widget", search: false },
  { name: "application.enabled", resource: "application", search: false },
  { name: "application.disabled", resource: "application", search: false },
  { name: "identity.invitation.created", resource: "invitation", search: false },
  { name: "identity.invitation.accepted", resource: "invitation", search: false },
  { name: "identity.invitation.revoked", resource: "invitation", search: false },
  { name: "identity.guest.granted", resource: "grant", search: false },
  { name: "identity.guest.revoked", resource: "grant", search: false },
  { name: "identity.device.paired", resource: "device", search: false },
  { name: "identity.device.revoked", resource: "device", search: false },
  { name: "sharing.link.created", resource: "share", search: false },
  { name: "sharing.link.revoked", resource: "share", search: false },
  { name: "sharing.publication.created", resource: "public-file", search: true },
  { name: "sharing.publication.withdrawn", resource: "public-file", search: true },
  { name: "storage.object.created", resource: "file", search: true },
  { name: "storage.object.updated", resource: "file", search: true },
  { name: "storage.object.deleted", resource: "file", search: true },
  { name: "storage.upload.completed", resource: "upload", search: false },
  { name: "storage.upload.failed", resource: "upload", search: false },
  { name: "storage.upload.expired", resource: "upload", search: false },
  { name: "storage.upload.aborted", resource: "upload", search: false },
  { name: "workflow.run.created", resource: "run", search: false },
  { name: "workflow.run.started", resource: "run", search: false },
  { name: "workflow.run.updated", resource: "run", search: false },
  { name: "workflow.run.completed", resource: "run", search: false },
  { name: "workflow.run.failed", resource: "run", search: false },
  { name: "workflow.run.cancelled", resource: "run", search: false },
  { name: "workflow.run.timed_out", resource: "run", search: false },
  { name: "workflow.approval.requested", resource: "approval", search: false },
  { name: "workflow.approval.resolved", resource: "approval", search: false },
  { name: "workflow.report.published", resource: "report", search: true },
  { name: "workflow.report.withdrawn", resource: "report", search: true },
  { name: "machine.paired", resource: "machine", search: false },
  { name: "machine.online", resource: "machine", search: false },
  { name: "machine.offline", resource: "machine", search: false },
  { name: "machine.revoked", resource: "machine", search: false },
  { name: "settings.updated", resource: "settings", search: false },
  { name: "fixture.item.created", resource: "item", search: true },
  { name: "fixture.item.updated", resource: "item", search: true },
  { name: "fixture.item.deleted", resource: "item", search: true },
  { name: "demo.resource.created", resource: "demo", search: true },
  { name: "demo.resource.updated", resource: "demo", search: true },
  { name: "demo.resource.deleted", resource: "demo", search: true }
] as const
