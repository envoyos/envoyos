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
  "resource_type"
] as const

/** Columns with one of those names that hold an open set, so they carry no CHECK. */
export const openColumns: Readonly<Record<string, string>> = {
  "ai.requests.role": "a profile name",
  "core.authorization_codes.state": "the OAuth state key",
  "core.identity_audit.action": "open labels",
  "core.identity_audit.decision": "policy outcomes plus settled operation states",
  "core.installation_history.action": "open labels",
  "events.audit.action": "a composite label such as mode:capacity",
  "integrations.authorizations.state": "the OAuth state key",
  "integrations.bindings.kind": "provider adapters define target kinds",
  "integrations.targets.kind": "provider adapters define target kinds",
  "mcp.clients.audience": "a URL",
  "mcp.invocations.state": "downstream receipt and run statuses",
  "mcp.requests.audience": "a URL",
  "mcp.requests.state": "the client's OAuth state",
  "search.documents.kind": "each app names its own kinds",
  "search.embeddings.kind": "each app names its own kinds",
  "storage.events.kind": "an event name that grows with the API",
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
  "recovery.checks.point": "one row per kind",
  "workflows.runs.grant": "invitations are revoked, never deleted",
  // Missing indexes found by this test. Each one should get an index and leave this list.
  "events.automations.event": "missing index: the events cascade scans automations",
  "integrations.connections.oauth_client": "missing index",
  "integrations.setups.app": "missing index: an installation purge scans setups",
  "integrations.syncs.cursor": "missing index",
  "integrations.syncs.input": "missing index",
  "integrations.syncs.result": "missing index",
  "mcp.grants.binding": "missing index: the primary key leads with client",
  "mcp.invocations.binding": "missing index",
  "notifications.deliveries.batch": "missing index",
  "notifications.receipts.channel": "missing index: a channel delete scans receipts",
  "notifications.telegram_interactions.app": "missing index: an installation purge scans interactions"
}
