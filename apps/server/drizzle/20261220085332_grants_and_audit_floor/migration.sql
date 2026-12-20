-- Replace schema-wide grants with one reviewed grant per table. Audit tables are append-only for the runtime.
REVOKE ALL ON ALL TABLES IN SCHEMA agents, ai, core, events, integrations, knowledge, library, mcp, notifications, recovery, search, storage, telemetry, webhooks, workflows FROM runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON agents.controls TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON agents.definitions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON agents.pending_events TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON agents.runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON agents.steps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON ai.connections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ai.limits TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai.profiles TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ai.requests TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.app_sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.authorization_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.blocked_capabilities TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.credentials TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.demo_items TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.devices TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.guests TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.idempotency TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.identity_audit TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.installation_history TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.installation_operations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.installations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.invitations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.owner TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.passkey_challenges TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.passkeys TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.paused_schedules TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.recovery_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.security_limits TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.session_families TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.setting_overrides TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.setting_revisions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.share_sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.share_uploads TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.shares TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.workload_attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.workspace_grants TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (error, outcome) ON events.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON events.audit TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON events.automations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON events.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.enabled_apps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON events.outbox TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON events.publications TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON events.revisions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON events.rules TO runtime;
--> statement-breakpoint
GRANT SELECT, UPDATE ON events.subscribers TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON integrations.api_clients TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON integrations.authorizations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.bindings TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.call_windows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.connections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.executions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.grants TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.setups TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.syncs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.targets TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.tool_packages TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON knowledge.evaluations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON knowledge.indexes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON library.instructions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON library.memories TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON mcp.clients TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON mcp.grants TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (state) ON mcp.invocations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.programs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.refresh_tokens TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.requests TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.challenges TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifications.channels TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifications.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifications.inbox TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.occurrences TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.preferences TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (finished, outcome, status) ON notifications.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_interactions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_links TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_updates TO runtime;
--> statement-breakpoint
GRANT SELECT ON recovery.checks TO runtime;
--> statement-breakpoint
GRANT SELECT ON recovery.isolation TO runtime;
--> statement-breakpoint
GRANT SELECT ON recovery.points TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.documents TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.embeddings TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON search.rebuilds TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON search.state TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON storage.blobs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.collections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (published_at) ON storage.events TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.moves TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.native_objects TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON storage.objects TO runtime;
--> statement-breakpoint
GRANT SELECT, UPDATE ON storage.placement TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.processing_jobs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.quotas TO runtime;
--> statement-breakpoint
GRANT SELECT ON storage.recovery_pins TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON storage.upload_parts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.uploads TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON telemetry.incidents TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON telemetry.notes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (elapsed, outcome, reason, status) ON webhooks.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON webhooks.endpoints TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.approvals TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON workflows.history TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.machines TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.occurrences TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.reports TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.schedule_changes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.schedules TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.steps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_flows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.worker_policies TO runtime;

--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.retention_runs TO runtime;
--> statement-breakpoint
-- The runtime cannot delete audit rows. This function, owned by the migrator, prunes them and refuses any cut inside 365 days.
CREATE FUNCTION core.prune_audit(p_before bigint, p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  floor_before bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint - 365::bigint * 86400000;
  removed integer := 0;
  batch integer;
BEGIN
  IF p_before > floor_before THEN
    RAISE EXCEPTION 'audit records are kept for at least 365 days' USING ERRCODE = 'check_violation';
  END IF;
  IF p_limit NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'invalid batch size' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  DELETE FROM core.identity_audit WHERE id IN
    (SELECT id FROM core.identity_audit WHERE at < p_before ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS batch = ROW_COUNT; removed := removed + batch;
  DELETE FROM core.installation_history WHERE id IN
    (SELECT id FROM core.installation_history WHERE at < p_before ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS batch = ROW_COUNT; removed := removed + batch;
  DELETE FROM events.audit WHERE id IN
    (SELECT id FROM events.audit WHERE at < p_before ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS batch = ROW_COUNT; removed := removed + batch;
  RETURN removed;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION core.prune_audit(bigint, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION core.prune_audit(bigint, integer) TO runtime;
