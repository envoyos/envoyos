/** Text column names that usually hold a closed set, so a CHECK constraint must pin their values. */
export const closedColumnNames = [
  "status",
  "state",
  "kind",
  "mode",
  "outcome",
  "decision",
  "phase",
  "severity",
  "role",
  "action",
  "audience",
  "scope",
  "source",
  "destination",
  "misfire",
  "on_failure",
  "resource_type",
  "environment",
  "format"
] as const

/** Columns with one of those names that hold an open set, so they carry no CHECK. */
export const openColumns: Readonly<Record<string, string>> = {
  "ai.requests.role": "a profile name",
  "ai.usage_days.role": "a profile name, or empty for none",
  "core.authorization_codes.state": "the OAuth state key",
  "core.identity_audit.action": "open labels",
  "core.identity_audit.decision": "policy outcomes plus settled operation states",
  "core.installation_history.action": "open labels",
  "events.audit.action": "a composite label such as mode:capacity",
  "events.rules.source": "the source app's manifest id",
  "integrations.authorizations.state": "the OAuth state key",
  "integrations.bindings.kind": "provider adapters define target kinds",
  "integrations.targets.kind": "provider adapters define target kinds",
  "mcp.clients.audience": "a URL",
  "mcp.invocations.state": "downstream receipt and run statuses",
  "mcp.requests.audience": "a URL",
  "mcp.requests.state": "the client's OAuth state",
  "search.documents.kind": "each app names its own kinds",
  "search.embedding_queue.kind": "each app names its own kinds",
  "search.embeddings.kind": "each app names its own kinds",
  "search.links.kind": "each app names its own kinds",
  "storage.moves.destination": "a provider location name",
  "storage.moves.source": "a provider location name",
  "webhooks.endpoints.destination": "a URL",
  "webhooks.receipts.kind": "the upstream event type"
}

/**
 * Foreign keys, as `schema.table.column[,column]`, whose columns lead no index. A delete of the referenced row scans
 * the referencing table, so each entry needs a reason.
 */
export const unindexedForeignKeys: Readonly<Record<string, string>> = {
  "events.attempts.subscriber": "the subscribers are a fixed seed list that is never deleted",
  "events.receipts.subscriber": "the subscribers are a fixed seed list that is never deleted",
  "notifications.challenges.destination": "cleared before its vault record is erased",
  "workflows.runs.grant": "invitations are revoked, never deleted"
}

/**
 * App columns typed `uuid` without a foreign key to `core.installations`. An app column is `uuid` when it cascades
 * from its installation and `text` otherwise, like `events.outbox.app`, so each exception needs a reason.
 */
export const installationUuids: Readonly<Record<string, string>> = {
  "core.installation_history.installation": "history outlives the installation and joins it by primary key",
  "workflows.schedule_changes.app": "a trigger records a deleted installation so reconciliation removes its schedules"
}
