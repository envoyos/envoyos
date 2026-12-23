-- Hand-written: drizzle-kit does not manage grants. Purging an app deletes the rows it left in these tables, in the
-- transaction that deletes its installation, so the runtime needs DELETE on each.
GRANT DELETE ON agents.definitions, knowledge.evaluations, integrations.syncs, integrations.bindings,
  webhooks.endpoints, notifications.inbox, core.app_sessions, core.shares TO runtime;
