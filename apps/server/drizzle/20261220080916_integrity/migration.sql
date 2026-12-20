ALTER TABLE "integrations"."executions" RENAME COLUMN "approvedBy" TO "approved_by";--> statement-breakpoint
ALTER TABLE "integrations"."targets" RENAME COLUMN "appAuthorized" TO "app_authorized";--> statement-breakpoint
ALTER TABLE "agents"."definitions" RENAME COLUMN "eventAfter" TO "event_after";--> statement-breakpoint
ALTER TABLE "agents"."definitions" RENAME COLUMN "lastEvent" TO "last_event";--> statement-breakpoint
ALTER TABLE "mcp"."clients" RENAME COLUMN "clientId" TO "client_id";--> statement-breakpoint
ALTER TABLE "mcp"."clients" RENAME COLUMN "codeSpent" TO "code_spent";--> statement-breakpoint
ALTER TABLE "mcp"."clients" RENAME COLUMN "accessExpires" TO "access_expires";--> statement-breakpoint
ALTER TABLE "mcp"."clients" RENAME COLUMN "lastUsed" TO "last_used";--> statement-breakpoint
ALTER TABLE "mcp"."requests" RENAME COLUMN "clientId" TO "client_id";--> statement-breakpoint
ALTER TABLE "workflows"."runs" RENAME COLUMN "bindingRevision" TO "binding_revision";--> statement-breakpoint
ALTER TABLE "workflows"."tool_flows" RENAME COLUMN "onFailure" TO "on_failure";--> statement-breakpoint
ALTER TABLE "workflows"."tool_flows" RENAME COLUMN "nextAt" TO "next_at";--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD COLUMN "credential" uuid;--> statement-breakpoint
ALTER TABLE "notifications"."challenges" ALTER COLUMN "destination" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "storage"."uploads" ALTER COLUMN "part_size" SET DATA TYPE bigint USING "part_size"::bigint;--> statement-breakpoint
CREATE INDEX "workload_running" ON "core"."workload_attempts" ("heartbeat") WHERE "status" = 'running';--> statement-breakpoint
CREATE INDEX "workspace_grants_installation" ON "core"."workspace_grants" ("installation");--> statement-breakpoint
CREATE INDEX "authorization_codes_family" ON "core"."authorization_codes" ("family");--> statement-breakpoint
CREATE INDEX "app_sessions_workspace_grant" ON "core"."app_sessions" ("workspace_grant");--> statement-breakpoint
CREATE INDEX "share_sessions_share_id" ON "core"."share_sessions" ("share_id");--> statement-breakpoint
CREATE INDEX "installation_history_at" ON "core"."installation_history" ("at");--> statement-breakpoint
CREATE INDEX "embeddings_app_kind_id" ON "search"."embeddings" ("app","kind","id");--> statement-breakpoint
CREATE INDEX "audit_at" ON "events"."audit" ("at");--> statement-breakpoint
CREATE INDEX "api_clients_credential" ON "integrations"."api_clients" ("credential");--> statement-breakpoint
CREATE INDEX "authorizations_reconnect" ON "integrations"."authorizations" ("reconnect");--> statement-breakpoint
CREATE INDEX "bindings_connection" ON "integrations"."bindings" ("connection");--> statement-breakpoint
CREATE INDEX "connections_credential" ON "integrations"."connections" ("credential");--> statement-breakpoint
CREATE INDEX "executions_binding" ON "integrations"."executions" ("binding");--> statement-breakpoint
CREATE INDEX "executions_finished" ON "integrations"."executions" ("updated") WHERE "state" NOT IN ('pending', 'approved', 'running');--> statement-breakpoint
CREATE INDEX "deliveries_finished" ON "webhooks"."deliveries" ("created") WHERE "state" IN ('accepted', 'failed', 'unknown');--> statement-breakpoint
CREATE INDEX "endpoints_credential" ON "webhooks"."endpoints" ("credential");--> statement-breakpoint
CREATE INDEX "receipts_connection" ON "webhooks"."receipts" ("connection");--> statement-breakpoint
CREATE INDEX "receipts_received" ON "webhooks"."receipts" ("received");--> statement-breakpoint
CREATE INDEX "deliveries_channel" ON "notifications"."deliveries" ("channel");--> statement-breakpoint
CREATE INDEX "telegram_interactions_link" ON "notifications"."telegram_interactions" ("link");--> statement-breakpoint
CREATE INDEX "occurrences_at" ON "notifications"."occurrences" ("at");--> statement-breakpoint
CREATE INDEX "requests_finished" ON "ai"."requests" ("finished");--> statement-breakpoint
CREATE INDEX "memories_reference" ON "library"."memories" ("reference");--> statement-breakpoint
CREATE INDEX "agent_runs_agent" ON "agents"."runs" ("agent","revision");--> statement-breakpoint
CREATE INDEX "agent_runs_state" ON "agents"."runs" ("state");--> statement-breakpoint
CREATE INDEX "agent_runs_receipt" ON "agents"."runs" ("receipt");--> statement-breakpoint
CREATE INDEX "incidents_resolved" ON "telemetry"."incidents" ("resolved");--> statement-breakpoint
CREATE INDEX "invocations_started" ON "mcp"."invocations" ("started");--> statement-breakpoint
CREATE INDEX "occurrences_run" ON "workflows"."occurrences" ("run");--> statement-breakpoint
CREATE INDEX "attempts_open_lease" ON "workflows"."attempts" ("lease") WHERE "finished" IS NULL;--> statement-breakpoint
CREATE INDEX "attempts_open_machine" ON "workflows"."attempts" ("machine") WHERE "finished" IS NULL;--> statement-breakpoint
CREATE INDEX "runs_parent" ON "workflows"."runs" ("parent");--> statement-breakpoint
CREATE INDEX "runs_binding" ON "workflows"."runs" ("binding");--> statement-breakpoint
CREATE INDEX "runs_credential" ON "workflows"."runs" ("credential");--> statement-breakpoint
CREATE INDEX "runs_active" ON "workflows"."runs" ("app","status") WHERE "status" NOT IN ('completed', 'failed', 'cancelled', 'timed_out');--> statement-breakpoint
CREATE INDEX "runs_finished" ON "workflows"."runs" ("updated") WHERE "status" IN ('completed', 'failed', 'cancelled', 'timed_out');--> statement-breakpoint
CREATE INDEX "tool_flows_credential" ON "workflows"."tool_flows" ("credential");--> statement-breakpoint
CREATE INDEX "objects_previous_id" ON "storage"."objects" ("previous_id");--> statement-breakpoint
ALTER TABLE "core"."app_sessions" ADD CONSTRAINT "app_sessions_workspace_grant_workspace_grants_id_fkey" FOREIGN KEY ("workspace_grant") REFERENCES "core"."workspace_grants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."automations" ADD CONSTRAINT "automations_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."publications" ADD CONSTRAINT "publications_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_oauth_client_api_clients_id_fkey" FOREIGN KEY ("oauth_client") REFERENCES "integrations"."api_clients"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "integrations"."setups" ADD CONSTRAINT "setups_app_installations_id_fkey" FOREIGN KEY ("app") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_input_credentials_id_fkey" FOREIGN KEY ("input") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_cursor_credentials_id_fkey" FOREIGN KEY ("cursor") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_result_credentials_id_fkey" FOREIGN KEY ("result") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "notifications"."challenges" ADD CONSTRAINT "challenges_invitation_invitations_id_fkey" FOREIGN KEY ("invitation") REFERENCES "core"."invitations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."challenges" ADD CONSTRAINT "challenges_destination_credentials_id_fkey" FOREIGN KEY ("destination") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_batch_receipts_batch_fkey" FOREIGN KEY ("batch") REFERENCES "notifications"."receipts"("batch") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notifications"."telegram_interactions" ADD CONSTRAINT "telegram_interactions_app_installations_id_fkey" FOREIGN KEY ("app") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."receipts" ADD CONSTRAINT "receipts_channel_channels_id_fkey" FOREIGN KEY ("channel") REFERENCES "notifications"."channels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ai"."connections" ADD CONSTRAINT "connections_id_credentials_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."credentials"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "library"."memories" ADD CONSTRAINT "memories_reference_credentials_id_fkey" FOREIGN KEY ("reference") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "agents"."pending_events" ADD CONSTRAINT "pending_events_agent_revision_definitions_id_revision_fkey" FOREIGN KEY ("agent","revision") REFERENCES "agents"."definitions"("id","revision");--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_parent_runs_id_fkey" FOREIGN KEY ("parent") REFERENCES "agents"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_state_credentials_id_fkey" FOREIGN KEY ("state") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_receipt_executions_id_fkey" FOREIGN KEY ("receipt") REFERENCES "integrations"."executions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_agent_revision_definitions_id_revision_fkey" FOREIGN KEY ("agent","revision") REFERENCES "agents"."definitions"("id","revision");--> statement-breakpoint
ALTER TABLE "recovery"."checks" ADD CONSTRAINT "checks_point_points_id_fkey" FOREIGN KEY ("point") REFERENCES "recovery"."points"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "mcp"."grants" ADD CONSTRAINT "grants_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD CONSTRAINT "invocations_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."occurrences" ADD CONSTRAINT "occurrences_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."worker_policies" ADD CONSTRAINT "worker_policies_app_installations_id_fkey" FOREIGN KEY ("app") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_grant_invitations_id_fkey" FOREIGN KEY ("grant") REFERENCES "core"."invitations"("id");--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_parent_runs_id_fkey" FOREIGN KEY ("parent") REFERENCES "workflows"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."tool_flows" ADD CONSTRAINT "tool_flows_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "storage"."processing_jobs" ADD CONSTRAINT "processing_jobs_object_id_objects_id_fkey" FOREIGN KEY ("object_id") REFERENCES "storage"."objects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhooks"."attempts" DROP CONSTRAINT "attempts_delivery_deliveries_id_fkey", ADD CONSTRAINT "attempts_delivery_deliveries_id_fkey" FOREIGN KEY ("delivery") REFERENCES "webhooks"."deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhooks"."deliveries" DROP CONSTRAINT "deliveries_endpoint_endpoints_id_fkey", ADD CONSTRAINT "deliveries_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" DROP CONSTRAINT "receipts_endpoint_endpoints_id_fkey", ADD CONSTRAINT "receipts_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" DROP CONSTRAINT "deliveries_occurrence_occurrences_id_fkey", ADD CONSTRAINT "deliveries_occurrence_occurrences_id_fkey" FOREIGN KEY ("occurrence") REFERENCES "notifications"."occurrences"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" DROP CONSTRAINT "deliveries_channel_channels_id_fkey", ADD CONSTRAINT "deliveries_channel_channels_id_fkey" FOREIGN KEY ("channel") REFERENCES "notifications"."channels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agents"."steps" DROP CONSTRAINT "steps_run_runs_id_fkey", ADD CONSTRAINT "steps_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "agents"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."grants" DROP CONSTRAINT "grants_client_clients_id_fkey", ADD CONSTRAINT "grants_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."invocations" DROP CONSTRAINT "invocations_client_clients_id_fkey", ADD CONSTRAINT "invocations_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."refresh_tokens" DROP CONSTRAINT "refresh_tokens_client_clients_id_fkey", ADD CONSTRAINT "refresh_tokens_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."sessions" DROP CONSTRAINT "sessions_client_clients_id_fkey", ADD CONSTRAINT "sessions_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."moves" DROP CONSTRAINT "moves_blob_id_blobs_id_fkey", ADD CONSTRAINT "moves_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."objects" DROP CONSTRAINT "objects_source_id_objects_id_fkey", ADD CONSTRAINT "objects_source_id_objects_id_fkey" FOREIGN KEY ("source_id") REFERENCES "storage"."objects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."objects" DROP CONSTRAINT "objects_previous_id_objects_id_fkey", ADD CONSTRAINT "objects_previous_id_objects_id_fkey" FOREIGN KEY ("previous_id") REFERENCES "storage"."objects"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "core"."workload_attempts" ADD CONSTRAINT "workload_attempts_kind" CHECK ("kind" IN ('schedule', 'workflow'));--> statement-breakpoint
ALTER TABLE "core"."workload_attempts" ADD CONSTRAINT "workload_attempts_status" CHECK ("status" IN ('running', 'completed', 'failed', 'interrupted'));--> statement-breakpoint
ALTER TABLE "core"."blocked_capabilities" ADD CONSTRAINT "blocked_capabilities_capability" CHECK ("capability" IN ('storage', 'mcp', 'search'));--> statement-breakpoint
ALTER TABLE "core"."devices" ADD CONSTRAINT "devices_kind" CHECK ("kind" IN ('terminal', 'device', 'service', 'agent', 'worker'));--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD CONSTRAINT "invitations_role" CHECK ("role" IN ('reader', 'contributor', 'tester'));--> statement-breakpoint
ALTER TABLE "core"."passkey_challenges" ADD CONSTRAINT "passkey_challenges_mode" CHECK ("mode" IN ('recover', 'add', 'login', 'guest'));--> statement-breakpoint
ALTER TABLE "core"."owner" ADD CONSTRAINT "owner_setup_mode" CHECK ("setup_mode" IN ('browser', 'protected', 'recovery'));--> statement-breakpoint
ALTER TABLE "core"."session_families" ADD CONSTRAINT "session_families_kind" CHECK ("kind" IN ('owner', 'guest'));--> statement-breakpoint
ALTER TABLE "core"."shares" ADD CONSTRAINT "shares_resource_type" CHECK ("resource_type" IN ('text', 'file', 'collection', 'drop', 'document'));--> statement-breakpoint
ALTER TABLE "core"."shares" ADD CONSTRAINT "shares_audience" CHECK ("audience" IN ('guest', 'link', 'public'));--> statement-breakpoint
ALTER TABLE "core"."installation_history" ADD CONSTRAINT "installation_history_outcome" CHECK ("outcome" IN ('allow', 'deny', 'limit', 'approval'));--> statement-breakpoint
ALTER TABLE "core"."installations" ADD CONSTRAINT "installations_status" CHECK ("status" IN ('provisioning', 'active', 'disabled', 'removed', 'failed'));--> statement-breakpoint
ALTER TABLE "core"."setting_overrides" ADD CONSTRAINT "setting_overrides_scope" CHECK ("scope" IN ('device', 'application', 'owner'));--> statement-breakpoint
ALTER TABLE "search"."rebuilds" ADD CONSTRAINT "rebuilds_phase" CHECK ("phase" IN ('running', 'failed', 'complete'));--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_outcome" CHECK ("outcome" IN ('claimed', 'expired', 'completed', 'unknown', 'retry', 'quarantined', 'failed'));--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_state" CHECK ("state" IN ('pending', 'claimed', 'retry', 'completed', 'failed', 'unknown', 'quarantined'));--> statement-breakpoint
ALTER TABLE "events"."automations" ADD CONSTRAINT "automations_state" CHECK ("state" IN ('queued', 'waiting', 'running', 'approval', 'completed', 'failed', 'rejected', 'denied', 'superseded', 'expired', 'filtered', 'limited', 'unknown'));--> statement-breakpoint
ALTER TABLE "events"."subscribers" ADD CONSTRAINT "subscribers_mode" CHECK ("mode" IN ('active', 'paused', 'draining'));--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_provider" CHECK ("provider" IN ('openapi', 'google', 'posthog', 'workspace', 'github', 'cloudflare', 'vercel', 'anthropic', 'resend'));--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_state" CHECK ("state" IN ('active', 'reauthorize', 'quarantined', 'disconnected'));--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_health" CHECK ("health" IN ('healthy', 'unchecked', 'degraded', 'consent'));--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_state" CHECK ("state" IN ('pending', 'approved', 'running', 'completed', 'rejected', 'expired', 'failed', 'unknown'));--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_source" CHECK ("source" IN ('app', 'sync', 'owner', 'agent', 'mcp', 'workflow', 'program'));--> statement-breakpoint
ALTER TABLE "integrations"."setups" ADD CONSTRAINT "setups_state" CHECK ("state" IN ('pending', 'approved', 'denied'));--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_state" CHECK ("state" IN ('ready', 'running', 'blocked', 'paused'));--> statement-breakpoint
ALTER TABLE "integrations"."tool_packages" ADD CONSTRAINT "tool_packages_state" CHECK ("state" IN ('draft', 'active', 'retired'));--> statement-breakpoint
ALTER TABLE "webhooks"."attempts" ADD CONSTRAINT "attempts_outcome" CHECK ("outcome" IN ('sending', 'accepted', 'retry', 'failed', 'unknown'));--> statement-breakpoint
ALTER TABLE "webhooks"."deliveries" ADD CONSTRAINT "deliveries_state" CHECK ("state" IN ('pending', 'sending', 'retry', 'accepted', 'failed', 'unknown'));--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_provider" CHECK ("provider" IN ('openapi', 'google', 'posthog', 'workspace', 'github', 'cloudflare', 'vercel', 'anthropic', 'resend'));--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_provider" CHECK ("provider" IN ('openapi', 'google', 'posthog', 'workspace', 'github', 'cloudflare', 'vercel', 'anthropic', 'resend'));--> statement-breakpoint
ALTER TABLE "notifications"."challenges" ADD CONSTRAINT "challenges_delivery" CHECK ("delivery" IN ('accepted', 'rejected', 'unknown', 'pending', 'failed'));--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD CONSTRAINT "channels_kind" CHECK ("kind" IN ('email', 'telegram', 'push', 'sms'));--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_state" CHECK ("state" IN ('pending', 'sending', 'accepted', 'rejected', 'unknown', 'muted', 'failed'));--> statement-breakpoint
ALTER TABLE "notifications"."receipts" ADD CONSTRAINT "receipts_outcome" CHECK ("outcome" IN ('sending', 'accepted', 'rejected', 'unknown', 'pending', 'failed'));--> statement-breakpoint
ALTER TABLE "knowledge"."evaluations" ADD CONSTRAINT "evaluations_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "knowledge"."indexes" ADD CONSTRAINT "indexes_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "ai"."connections" ADD CONSTRAINT "connections_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "ai"."limits" ADD CONSTRAINT "limits_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "ai"."profiles" ADD CONSTRAINT "profiles_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "ai"."requests" ADD CONSTRAINT "requests_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "ai"."requests" ADD CONSTRAINT "requests_provider" CHECK ("provider" IN ('openai', 'anthropic', 'google', 'openrouter', 'cloudflare', 'ollama', 'compatible'));--> statement-breakpoint
ALTER TABLE "ai"."requests" ADD CONSTRAINT "requests_mode" CHECK ("mode" IN ('text', 'structured', 'embedding', 'vision', 'transcription', 'image', 'rerank'));--> statement-breakpoint
ALTER TABLE "ai"."requests" ADD CONSTRAINT "requests_state" CHECK ("state" IN ('running', 'completed', 'failed', 'cancelled', 'unresolved', 'reconciled'));--> statement-breakpoint
ALTER TABLE "library"."instructions" ADD CONSTRAINT "instructions_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "library"."instructions" ADD CONSTRAINT "instructions_kind" CHECK ("kind" IN ('skill', 'prompt', 'instructions'));--> statement-breakpoint
ALTER TABLE "library"."memories" ADD CONSTRAINT "memories_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "agents"."definitions" ADD CONSTRAINT "definitions_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_status" CHECK ("status" IN ('queued', 'waiting_children', 'running', 'waiting_approval', 'completed', 'failed', 'cancelled', 'timed_out'));--> statement-breakpoint
ALTER TABLE "agents"."steps" ADD CONSTRAINT "steps_kind" CHECK ("kind" IN ('model', 'tool', 'approval', 'retry', 'failure'));--> statement-breakpoint
ALTER TABLE "recovery"."checks" ADD CONSTRAINT "checks_kind" CHECK ("kind" IN ('archive', 'drill', 'last-success'));--> statement-breakpoint
ALTER TABLE "recovery"."isolation" ADD CONSTRAINT "isolation_phase" CHECK ("phase" IN ('sealed', 'quarantined', 'restored', 'released'));--> statement-breakpoint
ALTER TABLE "recovery"."points" ADD CONSTRAINT "points_state" CHECK ("state" IN ('Pending', 'Verified', 'Unusable'));--> statement-breakpoint
ALTER TABLE "telemetry"."incidents" ADD CONSTRAINT "incidents_environment" CHECK ("environment" IN ('development', 'staging', 'production'));--> statement-breakpoint
ALTER TABLE "telemetry"."incidents" ADD CONSTRAINT "incidents_severity" CHECK ("severity" IN ('critical', 'high', 'warning', 'info'));--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD CONSTRAINT "clients_discovery" CHECK ("discovery" IN ('direct', 'dynamic'));--> statement-breakpoint
ALTER TABLE "workflows"."schedules" ADD CONSTRAINT "schedules_misfire" CHECK ("misfire" IN ('skip', 'catch_up_once', 'catch_up_all'));--> statement-breakpoint
ALTER TABLE "workflows"."approvals" ADD CONSTRAINT "approvals_decision" CHECK ("decision" IN ('approve', 'reject'));--> statement-breakpoint
ALTER TABLE "workflows"."attempts" ADD CONSTRAINT "attempts_outcome" CHECK ("outcome" IN ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'running', 'retrying', 'reconciling', 'cancelling', 'cancelled', 'completed', 'failed', 'timed_out', 'expired', 'mismatch', 'unavailable'));--> statement-breakpoint
ALTER TABLE "workflows"."history" ADD CONSTRAINT "history_state" CHECK ("state" IN ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'running', 'retrying', 'reconciling', 'cancelling', 'cancelled', 'completed', 'failed', 'timed_out'));--> statement-breakpoint
ALTER TABLE "workflows"."worker_policies" ADD CONSTRAINT "worker_policies_state" CHECK ("state" IN ('active', 'paused', 'draining', 'stopped'));--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_environment" CHECK ("environment" IN ('private', 'demo'));--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_status" CHECK ("status" IN ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'running', 'retrying', 'reconciling', 'cancelling', 'cancelled', 'completed', 'failed', 'timed_out'));--> statement-breakpoint
ALTER TABLE "workflows"."steps" ADD CONSTRAINT "steps_mode" CHECK ("mode" IN ('safe', 'external', 'deduplicated', 'delay'));--> statement-breakpoint
ALTER TABLE "workflows"."steps" ADD CONSTRAINT "steps_state" CHECK ("state" IN ('started', 'completed', 'delayed', 'retryable', 'uncertain', 'cancelled', 'refused'));--> statement-breakpoint
ALTER TABLE "workflows"."tool_flows" ADD CONSTRAINT "tool_flows_on_failure" CHECK ("on_failure" IN ('pause', 'continue'));--> statement-breakpoint
ALTER TABLE "workflows"."tool_runs" ADD CONSTRAINT "tool_runs_status" CHECK ("status" IN ('ready', 'pending', 'running', 'completed', 'failed'));--> statement-breakpoint
ALTER TABLE "storage"."moves" ADD CONSTRAINT "moves_state" CHECK ("state" IN ('copying', 'switched', 'rolledBack', 'closed'));--> statement-breakpoint
ALTER TABLE "storage"."placement" ADD CONSTRAINT "placement_destination" CHECK ("destination" IN ('local', 'primary'));--> statement-breakpoint
ALTER TABLE "storage"."placement" ADD CONSTRAINT "placement_state" CHECK ("state" IN ('moving', 'failed', 'ready'));--> statement-breakpoint
ALTER TABLE "storage"."processing_jobs" ADD CONSTRAINT "processing_jobs_kind" CHECK ("kind" IN ('scan', 'metadata', 'thumbnail', 'pdf', 'ocr', 'derivative'));--> statement-breakpoint
ALTER TABLE "storage"."processing_jobs" ADD CONSTRAINT "processing_jobs_state" CHECK ("state" IN ('running', 'completed', 'retry', 'rejected'));--> statement-breakpoint
ALTER TABLE "storage"."uploads" ADD CONSTRAINT "uploads_state" CHECK ("state" IN ('pending', 'completed', 'failed', 'expired', 'aborted'));