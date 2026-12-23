CREATE SCHEMA "core";
--> statement-breakpoint
CREATE SCHEMA "search";
--> statement-breakpoint
CREATE SCHEMA "events";
--> statement-breakpoint
CREATE SCHEMA "integrations";
--> statement-breakpoint
CREATE SCHEMA "webhooks";
--> statement-breakpoint
CREATE SCHEMA "notifications";
--> statement-breakpoint
CREATE SCHEMA "knowledge";
--> statement-breakpoint
CREATE SCHEMA "ai";
--> statement-breakpoint
CREATE SCHEMA "library";
--> statement-breakpoint
CREATE SCHEMA "agents";
--> statement-breakpoint
CREATE SCHEMA "recovery";
--> statement-breakpoint
CREATE SCHEMA "mcp";
--> statement-breakpoint
CREATE SCHEMA "workflows";
--> statement-breakpoint
CREATE SCHEMA "storage";
--> statement-breakpoint
CREATE TABLE "core"."idempotency" (
	"principal" text,
	"application" text,
	"operation" text,
	"key_digest" text,
	"request_digest" text NOT NULL,
	"result_id" uuid NOT NULL,
	"created_at" bigint NOT NULL,
	CONSTRAINT "idempotency_pkey" PRIMARY KEY("principal","application","operation","key_digest")
);
--> statement-breakpoint
CREATE TABLE "core"."retention_runs" (
	"target" text PRIMARY KEY,
	"ran_at" bigint NOT NULL,
	"deleted" bigint NOT NULL,
	"complete" boolean NOT NULL,
	"failure" text
);
--> statement-breakpoint
CREATE TABLE "core"."blocked_capabilities" (
	"app" text,
	"capability" text,
	CONSTRAINT "blocked_capabilities_pkey" PRIMARY KEY("app","capability"),
	CONSTRAINT "blocked_capabilities_capability" CHECK ("capability" IN ('storage', 'mcp', 'search', 'apps'))
);
--> statement-breakpoint
CREATE TABLE "core"."devices" (
	"id" uuid PRIMARY KEY,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"app" text NOT NULL,
	"actions" text[] NOT NULL,
	"resource" uuid,
	"installation" uuid,
	"scopes" text[] DEFAULT '{}'::text[] NOT NULL,
	"code_digest" text UNIQUE,
	"poll_digest" text UNIQUE,
	"polls" integer DEFAULT 0 NOT NULL,
	"next_poll" bigint NOT NULL,
	"pair_until" bigint NOT NULL,
	"owner" uuid,
	"token_digest" text UNIQUE,
	"expires" bigint,
	"last_use" bigint,
	"revoked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "devices_kind" CHECK ("kind" IN ('terminal', 'device', 'service', 'agent', 'worker', 'app'))
);
--> statement-breakpoint
CREATE TABLE "core"."guests" (
	"id" uuid PRIMARY KEY,
	"disabled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."invitations" (
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"label" text NOT NULL,
	"app" text NOT NULL,
	"role" text NOT NULL,
	"workspace" text NOT NULL,
	"actions" text[] DEFAULT '{}'::text[] NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"digest" text UNIQUE,
	"guest_id" uuid,
	"created_at" bigint,
	"redeem_until" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"confirmed" boolean DEFAULT false NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "invitations_role" CHECK ("role" IN ('reader', 'contributor', 'tester'))
);
--> statement-breakpoint
CREATE TABLE "core"."workspace_grants" (
	"id" uuid PRIMARY KEY,
	"issuer" uuid NOT NULL,
	"guest" uuid NOT NULL,
	"installation" uuid NOT NULL,
	"workspace" text NOT NULL,
	"actions" text[] NOT NULL,
	"tester" boolean NOT NULL,
	"expires" bigint NOT NULL,
	"revision" integer NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."passkey_challenges" (
	"challenge" text PRIMARY KEY,
	"mode" text NOT NULL,
	"subject" uuid,
	"proof" text,
	"expires_at" bigint NOT NULL,
	CONSTRAINT "passkey_challenges_mode" CHECK ("mode" IN ('recover', 'add', 'login', 'guest'))
);
--> statement-breakpoint
CREATE TABLE "core"."passkeys" (
	"id" text PRIMARY KEY,
	"subject" uuid NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."owner" (
	"singleton" boolean PRIMARY KEY DEFAULT true,
	"id" uuid NOT NULL UNIQUE,
	"bootstrap" text,
	"setup_mode" text DEFAULT 'protected' NOT NULL,
	"username" text,
	"password_hash" text,
	"workspace_name" text,
	"display_name" text,
	"avatar" text,
	"expires_at" bigint,
	CONSTRAINT "single_owner" CHECK ("singleton"),
	CONSTRAINT "owner_setup_mode" CHECK ("setup_mode" IN ('browser', 'protected', 'recovery'))
);
--> statement-breakpoint
CREATE TABLE "core"."recovery_codes" (
	"digest" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "core"."identity_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"decision" text NOT NULL,
	"at" bigint NOT NULL,
	"trace" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."session_families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"subject" uuid NOT NULL,
	"kind" text NOT NULL,
	"verified" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	CONSTRAINT "session_families_kind" CHECK ("kind" IN ('owner', 'guest'))
);
--> statement-breakpoint
CREATE TABLE "core"."authorization_codes" (
	"state" text PRIMARY KEY,
	"app" text NOT NULL,
	"seed" text NOT NULL,
	"callback" text NOT NULL,
	"challenge" text NOT NULL,
	"code" text,
	"family" uuid,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."app_sessions" (
	"digest" text PRIMARY KEY,
	"family" uuid NOT NULL,
	"host" text NOT NULL,
	"workspace_grant" uuid,
	"app" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."credentials" (
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"service" text NOT NULL,
	"purpose" text NOT NULL,
	"version" text NOT NULL,
	"created_at" bigint,
	"rotated_at" bigint,
	"suspended" boolean DEFAULT false NOT NULL,
	"ciphertext" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."share_sessions" (
	"digest" text PRIMARY KEY,
	"share_id" uuid NOT NULL,
	"expires_at" bigint NOT NULL,
	"deadline" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."share_uploads" (
	"id" uuid PRIMARY KEY,
	"share_id" uuid NOT NULL,
	"revision" text,
	"content" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."shares" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"index_public" boolean DEFAULT false NOT NULL,
	"resource_type" text DEFAULT 'text' NOT NULL,
	"max_bytes" bigint DEFAULT 1073741824 NOT NULL,
	"max_files" integer DEFAULT 10 NOT NULL,
	"resource_id" uuid NOT NULL,
	"version" text NOT NULL,
	"resource_name" text,
	"installation_revision" integer,
	"revision" text,
	"snapshot" text,
	"live" boolean DEFAULT false NOT NULL,
	"audience" text NOT NULL,
	"guest_id" uuid,
	"actions" text[] NOT NULL,
	"token_digest" text,
	"passphrase_required" boolean DEFAULT false NOT NULL,
	"password_hash" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"retry_at" bigint DEFAULT 0 NOT NULL,
	"limit" integer,
	"created_at" bigint,
	"uses" integer DEFAULT 0 NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint,
	CONSTRAINT "shares_resource_type" CHECK ("resource_type" IN ('text', 'file', 'collection', 'drop', 'document')),
	CONSTRAINT "shares_audience" CHECK ("audience" IN ('guest', 'link', 'public'))
);
--> statement-breakpoint
CREATE TABLE "core"."app_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"caller" uuid NOT NULL,
	"provider" text NOT NULL,
	"publisher" text,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"version" integer NOT NULL,
	"contract" text,
	"mode" text DEFAULT 'allow' NOT NULL,
	"state" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"granted_at" bigint,
	"revoked_at" bigint,
	CONSTRAINT "app_links_use" UNIQUE("caller","provider","kind","name","version"),
	CONSTRAINT "app_links_kind" CHECK ("kind" IN ('operation', 'events', 'search', 'references', 'files')),
	CONSTRAINT "app_links_mode" CHECK ("mode" IN ('allow', 'ask', 'paused')),
	CONSTRAINT "app_links_state" CHECK ("state" IN ('pending', 'granted', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "core"."installation_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"installation" uuid NOT NULL,
	"at" bigint NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"reason" text NOT NULL,
	"outcome" text NOT NULL,
	"request_id" text NOT NULL,
	"previous_revision" integer NOT NULL,
	"revision" integer NOT NULL,
	"digest" text NOT NULL,
	"grants" jsonb NOT NULL,
	CONSTRAINT "installation_history_outcome" CHECK ("outcome" IN ('allow', 'deny', 'limit', 'approval'))
);
--> statement-breakpoint
CREATE TABLE "core"."installations" (
	"id" uuid PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"origin" text NOT NULL UNIQUE,
	"publisher" text NOT NULL,
	"digest" text NOT NULL,
	"release" jsonb NOT NULL,
	"name" text,
	"locked_name" text,
	"credential" text,
	"proof_key" text,
	"revision" integer NOT NULL,
	"status" text NOT NULL,
	"grants" jsonb NOT NULL,
	"restoring" uuid,
	"restore_receipt" jsonb,
	"restore_generation" integer DEFAULT 1 NOT NULL,
	"healthy" boolean DEFAULT false NOT NULL,
	"last_used" bigint,
	CONSTRAINT "installations_status" CHECK ("status" IN ('provisioning', 'active', 'disabled', 'removed', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "core"."intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"source" uuid,
	"owner" uuid NOT NULL,
	"action" text NOT NULL,
	"subject" jsonb NOT NULL,
	"state" text DEFAULT 'open' NOT NULL,
	"handler" uuid,
	"handler_id" text,
	"run" uuid,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	CONSTRAINT "intent_action" CHECK ("action" IN ('open', 'edit', 'share', 'capture')),
	CONSTRAINT "intent_state" CHECK ("state" IN ('open', 'dispatched'))
);
--> statement-breakpoint
CREATE TABLE "core"."installation_operations" (
	"operation" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"installation" uuid NOT NULL UNIQUE,
	"hash" text NOT NULL,
	"step" integer DEFAULT 0 NOT NULL,
	"revision" integer NOT NULL,
	"origin" text NOT NULL UNIQUE,
	"digest" text NOT NULL,
	"release" jsonb NOT NULL,
	"grants" jsonb NOT NULL,
	"links" jsonb DEFAULT '[]' NOT NULL,
	"confirmations" jsonb DEFAULT '[]' NOT NULL,
	"token" text NOT NULL,
	"credential" text,
	"proof_key" text
);
--> statement-breakpoint
CREATE TABLE "core"."setting_overrides" (
	"owner" uuid,
	"key" text,
	"scope" text,
	"target" text,
	"version" integer NOT NULL,
	"revision" bigint NOT NULL,
	"value" jsonb NOT NULL,
	CONSTRAINT "setting_overrides_pkey" PRIMARY KEY("owner","key","scope","target"),
	CONSTRAINT "setting_overrides_scope" CHECK ("scope" IN ('device', 'application', 'owner'))
);
--> statement-breakpoint
CREATE TABLE "core"."setting_revisions" (
	"owner" uuid,
	"key" text,
	"revision" bigint NOT NULL,
	CONSTRAINT "setting_revisions_pkey" PRIMARY KEY("owner","key")
);
--> statement-breakpoint
CREATE TABLE "search"."delivery_lease" (
	"id" integer PRIMARY KEY,
	"holder" uuid NOT NULL,
	"until" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search"."documents" (
	"app" text,
	"kind" text,
	"id" text,
	"owner" text NOT NULL,
	"revision" bigint NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"local_path" text,
	"semantic" boolean DEFAULT true NOT NULL,
	"digest" text NOT NULL,
	"deleted" boolean NOT NULL,
	"withdrawn" boolean DEFAULT false NOT NULL,
	"delivered_to" text,
	"indexed_at" bigint NOT NULL,
	CONSTRAINT "documents_pkey" PRIMARY KEY("app","kind","id")
);
--> statement-breakpoint
CREATE TABLE "search"."embedding_queue" (
	"model" text,
	"app" text,
	"kind" text,
	"id" text,
	"digest" text NOT NULL,
	"due" bigint NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reason" text,
	CONSTRAINT "embedding_queue_pkey" PRIMARY KEY("model","app","kind","id")
);
--> statement-breakpoint
CREATE TABLE "search"."embeddings" (
	"app" text,
	"kind" text,
	"id" text,
	"model" text,
	"dimension" integer NOT NULL,
	"digest" text NOT NULL,
	"embedding" vector NOT NULL,
	CONSTRAINT "embeddings_pkey" PRIMARY KEY("model","app","kind","id"),
	CONSTRAINT "embeddings_dimension" CHECK (vector_dims("embedding") = "dimension")
);
--> statement-breakpoint
CREATE TABLE "search"."generations" (
	"app" text PRIMARY KEY,
	"generation" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search"."links" (
	"app" text,
	"kind" text,
	"id" text,
	"relation" text,
	"target_app" text,
	"target_kind" text,
	"target_id" text,
	"owner" text,
	CONSTRAINT "links_pkey" PRIMARY KEY("app","kind","id","relation","target_app","target_kind","target_id","owner")
);
--> statement-breakpoint
CREATE TABLE "search"."models" (
	"key" text PRIMARY KEY,
	"purpose" text NOT NULL,
	"profile" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"dimension" integer NOT NULL,
	"privacy" text NOT NULL,
	"state" text NOT NULL,
	"created" bigint NOT NULL,
	"activated" bigint,
	CONSTRAINT "models_key_dimension" UNIQUE("key","dimension"),
	CONSTRAINT "models_purpose" CHECK ("purpose" IN ('search', 'knowledge')),
	CONSTRAINT "models_privacy" CHECK ("privacy" IN ('public', 'internal', 'confidential', 'private', 'restricted')),
	CONSTRAINT "models_state" CHECK ("state" IN ('building', 'active', 'retiring')),
	CONSTRAINT "models_dimension" CHECK ("dimension" IN (384, 768, 1024, 1536))
);
--> statement-breakpoint
CREATE TABLE "search"."rebuilds" (
	"id" integer PRIMARY KEY,
	"registry" text NOT NULL,
	"provider" integer NOT NULL,
	"cursor" text,
	"phase" text NOT NULL,
	"processed" integer NOT NULL,
	"failed" integer NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "rebuilds_phase" CHECK ("phase" IN ('running', 'failed', 'complete'))
);
--> statement-breakpoint
CREATE TABLE "events"."attempts" (
	"event" uuid,
	"subscriber" text,
	"generation" integer,
	"started" bigint NOT NULL,
	"outcome" text NOT NULL,
	"error" text,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("event","subscriber","generation"),
	CONSTRAINT "attempts_outcome" CHECK ("outcome" IN ('claimed', 'expired', 'completed', 'unknown', 'retry', 'quarantined', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "events"."audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event" uuid,
	"subscriber" text NOT NULL,
	"actor" uuid NOT NULL,
	"reason" text NOT NULL,
	"action" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."automations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"rule" uuid NOT NULL,
	"event" uuid NOT NULL,
	"revision" integer NOT NULL,
	"state" text DEFAULT 'queued' NOT NULL,
	"step" integer DEFAULT 0 NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"created" bigint NOT NULL,
	"due" bigint NOT NULL,
	"started" bigint,
	"approved_until" bigint,
	"attempts" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"history" jsonb DEFAULT '[]' NOT NULL,
	"values" jsonb DEFAULT '{}' NOT NULL,
	"cost" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "automations_state" CHECK ("state" IN ('queued', 'waiting', 'running', 'approval', 'completed', 'failed', 'rejected', 'denied', 'superseded', 'expired', 'filtered', 'limited', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "events"."deliveries" (
	"event" uuid,
	"subscriber" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"due" bigint NOT NULL,
	"error" text,
	CONSTRAINT "deliveries_pkey" PRIMARY KEY("event","subscriber"),
	CONSTRAINT "deliveries_state" CHECK ("state" IN ('pending', 'claimed', 'retry', 'completed', 'failed', 'unknown', 'quarantined'))
);
--> statement-breakpoint
CREATE TABLE "events"."enabled_apps" (
	"id" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "events"."outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"resource" text NOT NULL,
	"resource_id" text NOT NULL,
	"name" text NOT NULL,
	"version" integer NOT NULL,
	"revision" bigint NOT NULL,
	"occurred" bigint NOT NULL,
	"trace" text NOT NULL,
	"originating_span" text DEFAULT nullif(current_setting('workspace.originating_span', true), ''),
	"correlation" uuid NOT NULL,
	"causation" uuid,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."publications" (
	"app" text,
	"key" uuid,
	"digest" text NOT NULL,
	"event" uuid NOT NULL,
	"fields" jsonb NOT NULL,
	"owner" uuid NOT NULL,
	"chain" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	CONSTRAINT "publications_pkey" PRIMARY KEY("app","key")
);
--> statement-breakpoint
CREATE TABLE "events"."receipts" (
	"event" uuid,
	"subscriber" text,
	"completed" bigint NOT NULL,
	CONSTRAINT "receipts_pkey" PRIMARY KEY("event","subscriber")
);
--> statement-breakpoint
CREATE TABLE "events"."revisions" (
	"app" text,
	"resource" text,
	"resource_id" text,
	"revision" bigint NOT NULL,
	CONSTRAINT "revisions_pkey" PRIMARY KEY("app","resource","resource_id")
);
--> statement-breakpoint
CREATE TABLE "events"."routes" (
	"name" text PRIMARY KEY,
	"resource" text NOT NULL,
	"search" boolean NOT NULL,
	"webhooks" boolean NOT NULL,
	"inbox" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"source" text NOT NULL,
	"topic" text NOT NULL,
	"version" integer NOT NULL,
	"revision" integer NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"definition" jsonb NOT NULL,
	"pins" jsonb NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."subscribers" (
	"id" text PRIMARY KEY,
	"mode" text DEFAULT 'active' NOT NULL,
	"capacity" integer NOT NULL,
	"retries" integer NOT NULL,
	CONSTRAINT "subscribers_mode" CHECK ("mode" IN ('active', 'paused', 'draining'))
);
--> statement-breakpoint
CREATE TABLE "integrations"."api_clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"callback" text NOT NULL,
	"credential" uuid NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."authorizations" (
	"imported" jsonb,
	"state" text PRIMARY KEY,
	"owner" uuid NOT NULL,
	"verifier" text NOT NULL,
	"callback" text NOT NULL,
	"label" text NOT NULL,
	"reconnect" uuid,
	"revision" integer,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."bindings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"slot" text NOT NULL,
	"environment" text NOT NULL,
	"connection" uuid NOT NULL,
	"installation_revision" integer,
	"connection_revision" integer NOT NULL,
	"policy" jsonb DEFAULT '{}' NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "bindings_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "integrations"."call_windows" (
	"binding" uuid PRIMARY KEY,
	"day" integer NOT NULL,
	"calls" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"provider" text NOT NULL,
	"origin" text NOT NULL,
	"oauth_client" uuid,
	"routes" jsonb,
	"subject" text NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"credential" uuid NOT NULL,
	"scopes" text[] NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"expires" bigint,
	"refresh_until" bigint,
	"last_used" bigint,
	"checked" bigint,
	"health" text DEFAULT 'healthy' NOT NULL,
	"revocation" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"cooldown" bigint,
	CONSTRAINT "connections_provider" CHECK ("provider" IN ('openapi', 'google', 'posthog', 'workspace', 'github', 'cloudflare', 'vercel', 'anthropic', 'resend')),
	CONSTRAINT "connections_state" CHECK ("state" IN ('active', 'reauthorize', 'quarantined', 'disconnected')),
	CONSTRAINT "connections_health" CHECK ("health" IN ('healthy', 'unchecked', 'degraded', 'consent'))
);
--> statement-breakpoint
CREATE TABLE "integrations"."executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"binding" uuid NOT NULL,
	"revision" integer NOT NULL,
	"connection" uuid NOT NULL,
	"target" text NOT NULL,
	"operation" text NOT NULL,
	"key" text NOT NULL,
	"digest" text NOT NULL,
	"state" text NOT NULL,
	"source" text NOT NULL,
	"started" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"trace" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"reason" text,
	"approved_by" uuid,
	CONSTRAINT "executions_state" CHECK ("state" IN ('pending', 'approved', 'running', 'completed', 'rejected', 'expired', 'failed', 'unknown')),
	CONSTRAINT "executions_source" CHECK ("source" IN ('app', 'sync', 'owner', 'agent', 'mcp', 'workflow', 'program'))
);
--> statement-breakpoint
CREATE TABLE "integrations"."grants" (
	"binding" uuid,
	"operation" text,
	"principal" uuid,
	"revision" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "grants_pkey" PRIMARY KEY("binding","operation","principal")
);
--> statement-breakpoint
CREATE TABLE "integrations"."setups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" uuid NOT NULL,
	"revision" integer NOT NULL,
	"slot" text NOT NULL,
	"expires" bigint NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	CONSTRAINT "setups_state" CHECK ("state" IN ('pending', 'approved', 'denied'))
);
--> statement-breakpoint
CREATE TABLE "integrations"."syncs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"binding" uuid NOT NULL,
	"revision" integer NOT NULL,
	"operation" text NOT NULL,
	"input" uuid NOT NULL,
	"cursor" uuid,
	"result" uuid,
	"interval" integer NOT NULL,
	"due" bigint NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"pages" integer DEFAULT 0 NOT NULL,
	"state" text NOT NULL,
	"last_success" bigint,
	"reason" text,
	"failures" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "syncs_state" CHECK ("state" IN ('ready', 'running', 'blocked', 'paused'))
);
--> statement-breakpoint
CREATE TABLE "integrations"."targets" (
	"connection" uuid,
	"revision" integer NOT NULL,
	"kind" text,
	"target" text,
	"app_authorized" boolean DEFAULT false NOT NULL,
	"label" text NOT NULL,
	CONSTRAINT "targets_pkey" PRIMARY KEY("connection","kind","target")
);
--> statement-breakpoint
CREATE TABLE "integrations"."tool_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"slug" text NOT NULL,
	"version" integer NOT NULL,
	"publisher" text NOT NULL,
	"digest" text NOT NULL,
	"format" text NOT NULL,
	"host" text NOT NULL,
	"tools" jsonb NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"deployed" boolean DEFAULT false NOT NULL,
	"created" bigint NOT NULL,
	CONSTRAINT "tool_packages_state" CHECK ("state" IN ('draft', 'active', 'retired')),
	CONSTRAINT "tool_packages_format" CHECK ("format" IN ('openapi', 'graphql', 'mcp'))
);
--> statement-breakpoint
CREATE TABLE "webhooks"."attempts" (
	"delivery" uuid,
	"generation" integer,
	"version" integer NOT NULL,
	"started" bigint NOT NULL,
	"elapsed" bigint,
	"status" integer,
	"outcome" text NOT NULL,
	"reason" text,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("delivery","generation"),
	CONSTRAINT "attempts_outcome" CHECK ("outcome" IN ('sending', 'accepted', 'retry', 'failed', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "webhooks"."deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event" uuid NOT NULL,
	"endpoint" uuid NOT NULL,
	"body" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"created" bigint NOT NULL,
	"due" bigint NOT NULL,
	CONSTRAINT "deliveries_state" CHECK ("state" IN ('pending', 'sending', 'retry', 'accepted', 'failed', 'unknown'))
);
--> statement-breakpoint
CREATE TABLE "webhooks"."endpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"label" text NOT NULL,
	"provider" text,
	"connection" uuid,
	"connection_revision" integer,
	"destination" text,
	"app" text,
	"events" text[] NOT NULL,
	"credential" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"since" bigint NOT NULL,
	"rejected" integer DEFAULT 0 NOT NULL,
	"last_failure" text,
	"last_rejected" bigint,
	CONSTRAINT "endpoints_provider" CHECK ("provider" IN ('openapi', 'google', 'posthog', 'workspace', 'github', 'cloudflare', 'vercel', 'anthropic', 'resend'))
);
--> statement-breakpoint
CREATE TABLE "webhooks"."receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"endpoint" uuid NOT NULL,
	"provider" text NOT NULL,
	"connection" uuid NOT NULL,
	"delivery" text NOT NULL,
	"kind" text NOT NULL,
	"digest" text NOT NULL,
	"received" bigint NOT NULL,
	CONSTRAINT "receipts_provider" CHECK ("provider" IN ('openapi', 'google', 'posthog', 'workspace', 'github', 'cloudflare', 'vercel', 'anthropic', 'resend'))
);
--> statement-breakpoint
CREATE TABLE "notifications"."challenges" (
	"invitation" uuid PRIMARY KEY,
	"destination" uuid,
	"link" text UNIQUE,
	"code" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires" bigint NOT NULL,
	"sent" bigint,
	"verified" boolean DEFAULT false NOT NULL,
	"delivery" text NOT NULL,
	CONSTRAINT "challenges_delivery" CHECK ("delivery" IN ('accepted', 'rejected', 'unknown', 'pending', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "notifications"."channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"credential" uuid,
	"link" uuid,
	"fingerprint" text NOT NULL,
	"origin" text,
	"device" text,
	"verified" bigint,
	"disabled" bigint,
	"created" bigint NOT NULL,
	"code" text,
	"expires" bigint,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "channels_kind" CHECK ("kind" IN ('email', 'telegram', 'push', 'sms')),
	CONSTRAINT "channels_target" CHECK (case when "kind" = 'telegram'
      then "credential" is null and ("link" is not null or "disabled" is not null)
      else "link" is null and ("credential" is not null or "disabled" is not null) end)
);
--> statement-breakpoint
CREATE TABLE "notifications"."deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"occurrence" uuid NOT NULL,
	"channel" uuid NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"due" bigint NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"status" integer,
	"reason" text,
	"sent_at" bigint,
	"batch" uuid,
	"updated" bigint NOT NULL,
	CONSTRAINT "deliveries_state" CHECK ("state" IN ('pending', 'sending', 'accepted', 'rejected', 'unknown', 'muted', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "notifications"."inbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"category" text NOT NULL,
	"group_key" text NOT NULL,
	"content" jsonb NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"updated" bigint NOT NULL,
	"read" bigint
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_interactions" (
	"hash" text PRIMARY KEY,
	"link" uuid NOT NULL,
	"app" uuid NOT NULL,
	"revision" integer NOT NULL,
	"command" text NOT NULL,
	"dedupe" text NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."occurrences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" text NOT NULL,
	"dedupe" text NOT NULL,
	"item" uuid NOT NULL,
	"at" bigint NOT NULL,
	"content" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."preferences" (
	"owner" uuid,
	"app" text,
	"category" text,
	"rule" jsonb NOT NULL,
	CONSTRAINT "preferences_pkey" PRIMARY KEY("owner","app","category")
);
--> statement-breakpoint
CREATE TABLE "notifications"."receipts" (
	"batch" uuid PRIMARY KEY,
	"channel" uuid NOT NULL,
	"started" bigint NOT NULL,
	"finished" bigint,
	"outcome" text NOT NULL,
	"status" integer,
	"total" integer NOT NULL,
	CONSTRAINT "receipts_outcome" CHECK ("outcome" IN ('sending', 'accepted', 'rejected', 'unknown', 'pending', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_codes" (
	"owner" uuid PRIMARY KEY,
	"hash" text NOT NULL UNIQUE,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL UNIQUE,
	"chat_id" text NOT NULL UNIQUE,
	"telegram_user_id" text NOT NULL,
	"name" text,
	"linked_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_updates" (
	"id" text PRIMARY KEY,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge"."evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"created" bigint NOT NULL,
	"report" jsonb NOT NULL,
	CONSTRAINT "evaluations_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "knowledge"."indexes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"created" bigint NOT NULL,
	"model" text NOT NULL,
	"active" boolean NOT NULL,
	"config" jsonb NOT NULL,
	CONSTRAINT "indexes_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "ai"."connections" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	CONSTRAINT "connections_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "ai"."limits" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"key" text NOT NULL,
	"config" jsonb NOT NULL,
	CONSTRAINT "limits_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "ai"."profiles" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"revision" integer NOT NULL,
	"current" boolean NOT NULL,
	"config" jsonb NOT NULL,
	"created" bigint NOT NULL,
	CONSTRAINT "profiles_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "ai"."requests" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"key" text NOT NULL,
	"attempt" integer NOT NULL,
	"trace" text NOT NULL,
	"agent" text,
	"run" text,
	"workflow" text,
	"profile" text NOT NULL,
	"role" text,
	"revision" integer NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"mode" text NOT NULL,
	"state" text NOT NULL,
	"reason" text,
	"pricing" integer,
	"reserved" bigint NOT NULL,
	"cost" bigint,
	"estimated" integer NOT NULL,
	"input" integer,
	"cached" integer,
	"output" integer,
	"reasoning" integer,
	"tools" integer,
	"started" bigint NOT NULL,
	"first" bigint,
	"finished" bigint,
	CONSTRAINT "requests_environment" CHECK ("environment" IN ('development', 'staging', 'production')),
	CONSTRAINT "requests_provider" CHECK ("provider" IN ('openai', 'anthropic', 'google', 'openrouter', 'cloudflare', 'ollama', 'compatible')),
	CONSTRAINT "requests_mode" CHECK ("mode" IN ('text', 'structured', 'embedding', 'vision', 'transcription', 'image', 'rerank')),
	CONSTRAINT "requests_state" CHECK ("state" IN ('running', 'completed', 'failed', 'cancelled', 'unresolved', 'reconciled'))
);
--> statement-breakpoint
CREATE TABLE "ai"."usage_days" (
	"owner" uuid,
	"environment" text,
	"day" bigint,
	"app" text,
	"agent" text DEFAULT '',
	"provider" text,
	"role" text DEFAULT '',
	"model" text,
	"settled" bigint DEFAULT 0 NOT NULL,
	"held" bigint DEFAULT 0 NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	"tokens" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_days_pkey" PRIMARY KEY("owner","environment","day","app","agent","provider","role","model"),
	CONSTRAINT "usage_days_environment" CHECK ("environment" IN ('development', 'staging', 'production')),
	CONSTRAINT "usage_days_provider" CHECK ("provider" IN ('openai', 'anthropic', 'google', 'openrouter', 'cloudflare', 'ollama', 'compatible'))
);
--> statement-breakpoint
CREATE TABLE "library"."instructions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"revision" integer NOT NULL,
	"updated" bigint NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"current" boolean NOT NULL,
	"definition" jsonb NOT NULL,
	CONSTRAINT "instructions_environment" CHECK ("environment" IN ('development', 'staging', 'production')),
	CONSTRAINT "instructions_kind" CHECK ("kind" IN ('skill', 'prompt', 'instructions'))
);
--> statement-breakpoint
CREATE TABLE "library"."memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"revision" integer NOT NULL,
	"updated" bigint NOT NULL,
	"app" text NOT NULL,
	"reference" uuid NOT NULL,
	"confirmed" boolean NOT NULL,
	"expires" bigint,
	"metadata" jsonb NOT NULL,
	CONSTRAINT "memories_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "agents"."controls" (
	"owner" uuid PRIMARY KEY,
	"paused_apps" text[] DEFAULT '{}'::text[] NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"epoch" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents"."definitions" (
	"id" uuid,
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"revision" integer,
	"active" boolean NOT NULL,
	"policy" jsonb NOT NULL,
	"created" bigint NOT NULL,
	"next" bigint,
	CONSTRAINT "definitions_pkey" PRIMARY KEY("id","revision"),
	CONSTRAINT "definitions_environment" CHECK ("environment" IN ('development', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TABLE "agents"."pending_events" (
	"agent" uuid,
	"revision" integer,
	"occurred" bigint,
	"event" uuid,
	"attempts" integer DEFAULT 0 NOT NULL,
	"retry_at" bigint,
	CONSTRAINT "pending_events_pkey" PRIMARY KEY("agent","revision","occurred","event")
);
--> statement-breakpoint
CREATE TABLE "agents"."runs" (
	"originating_span" text,
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"agent" uuid NOT NULL,
	"revision" integer NOT NULL,
	"grants" jsonb NOT NULL,
	"pins" jsonb NOT NULL,
	"epoch" integer NOT NULL,
	"parent" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"key" text NOT NULL,
	"digest" text NOT NULL,
	"status" text NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"turn" integer DEFAULT 0 NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"cost" bigint DEFAULT 0 NOT NULL,
	"budget" bigint NOT NULL,
	"state" uuid,
	"receipt" uuid,
	"call" uuid,
	"reason" text,
	"due" bigint NOT NULL,
	"created" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"deadline" bigint NOT NULL,
	"expires" bigint NOT NULL,
	CONSTRAINT "runs_owner_environment_app_key_unique" UNIQUE("owner","environment","app","key"),
	CONSTRAINT "runs_environment" CHECK ("environment" IN ('development', 'staging', 'production')),
	CONSTRAINT "runs_status" CHECK ("status" IN ('queued', 'waiting_children', 'running', 'waiting_approval', 'completed', 'failed', 'cancelled', 'timed_out'))
);
--> statement-breakpoint
CREATE TABLE "agents"."steps" (
	"run" uuid,
	"generation" integer,
	"kind" text NOT NULL,
	"operation" text,
	"reference" uuid,
	"created" bigint NOT NULL,
	CONSTRAINT "steps_pkey" PRIMARY KEY("run","generation"),
	CONSTRAINT "steps_kind" CHECK ("kind" IN ('model', 'tool', 'approval', 'retry', 'failure'))
);
--> statement-breakpoint
CREATE TABLE "recovery"."isolation" (
	"id" text PRIMARY KEY,
	"point" uuid NOT NULL,
	"phase" text NOT NULL,
	"changed" bigint NOT NULL,
	CONSTRAINT "isolation_phase" CHECK ("phase" IN ('sealed', 'quarantined', 'restored', 'released'))
);
--> statement-breakpoint
CREATE TABLE "mcp"."clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"name" text NOT NULL,
	"scopes" jsonb NOT NULL,
	"discovery" text NOT NULL,
	"audience" text NOT NULL,
	"client_id" text NOT NULL,
	"redirect" text NOT NULL,
	"ongoing" boolean NOT NULL,
	"challenge" text NOT NULL,
	"code" text UNIQUE,
	"code_spent" boolean DEFAULT false NOT NULL,
	"digest" text UNIQUE,
	"access_expires" bigint,
	"last_used" bigint,
	"created" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	"window" bigint NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "clients_discovery" CHECK ("discovery" IN ('direct', 'dynamic'))
);
--> statement-breakpoint
CREATE TABLE "mcp"."grants" (
	"client" uuid,
	"app" text NOT NULL,
	"binding" uuid,
	"revision" integer NOT NULL,
	"operation" text,
	"target" text NOT NULL,
	CONSTRAINT "grants_pkey" PRIMARY KEY("client","binding","operation")
);
--> statement-breakpoint
CREATE TABLE "mcp"."invocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"client" uuid NOT NULL,
	"operation" text NOT NULL,
	"binding" uuid,
	"state" text NOT NULL,
	"trace" text NOT NULL,
	"started" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."programs" (
	"key" text PRIMARY KEY,
	"digest" text NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."refresh_tokens" (
	"digest" text PRIMARY KEY,
	"client" uuid NOT NULL,
	"spent" boolean DEFAULT false NOT NULL,
	"spent_at" bigint,
	"replay" text,
	"replay_expires" bigint
);
--> statement-breakpoint
CREATE TABLE "mcp"."requests" (
	"digest" text PRIMARY KEY,
	"audience" text NOT NULL,
	"client_id" text NOT NULL,
	"name" text NOT NULL,
	"redirect" text NOT NULL,
	"state" text,
	"challenge" text NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"client" uuid NOT NULL,
	"started" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"closed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflows"."machines" (
	"id" uuid PRIMARY KEY,
	"capabilities" text[] DEFAULT '{}'::text[] NOT NULL,
	"capacity" integer DEFAULT 0 NOT NULL,
	"advertised" integer DEFAULT 0 NOT NULL,
	"draining" boolean DEFAULT false NOT NULL,
	"heartbeat" bigint
);
--> statement-breakpoint
CREATE TABLE "workflows"."occurrences" (
	"schedule" uuid,
	"key" text,
	"revision" integer NOT NULL,
	"scheduled_at" bigint,
	"submitted_at" bigint NOT NULL,
	"run" uuid NOT NULL,
	CONSTRAINT "occurrences_pkey" PRIMARY KEY("schedule","key")
);
--> statement-breakpoint
CREATE TABLE "workflows"."schedule_changes" (
	"app" uuid PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "workflows"."schedules" (
	"id" uuid PRIMARY KEY,
	"installation_revision" integer,
	"stable_key" text,
	"job_version" integer,
	"declared" boolean DEFAULT false NOT NULL,
	"expires_after_ms" bigint,
	"last_skipped_at" bigint,
	"skip_reason" text,
	"owner" text NOT NULL,
	"app" text NOT NULL,
	"job" text NOT NULL,
	"input" jsonb NOT NULL,
	"rule" jsonb NOT NULL,
	"misfire" text NOT NULL,
	"catch_up_limit" integer NOT NULL,
	"allow_overlap" boolean NOT NULL,
	"next_at" bigint,
	"paused" boolean DEFAULT false NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "schedules_misfire" CHECK ("misfire" IN ('skip', 'catch_up_once', 'catch_up_all'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."approvals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"run" uuid NOT NULL,
	"generation" integer NOT NULL,
	"digest" text NOT NULL,
	"approver" text NOT NULL,
	"expires" bigint NOT NULL,
	"decision" text,
	"decided" bigint,
	CONSTRAINT "approvals_run_generation_unique" UNIQUE("run","generation"),
	CONSTRAINT "approvals_decision" CHECK ("decision" IN ('approve', 'reject'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."attempts" (
	"run" uuid,
	"generation" integer,
	"machine" text NOT NULL,
	"started" bigint NOT NULL,
	"finished" bigint,
	"outcome" text,
	"lease" bigint,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("run","generation"),
	CONSTRAINT "attempts_outcome" CHECK ("outcome" IN ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'running', 'retrying', 'reconciling', 'cancelling', 'cancelled', 'completed', 'failed', 'timed_out', 'expired', 'mismatch', 'unavailable'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."history" (
	"run" uuid,
	"sequence" integer,
	"at" bigint NOT NULL,
	"actor" text NOT NULL,
	"state" text NOT NULL,
	"detail" text NOT NULL,
	"progress" integer NOT NULL,
	CONSTRAINT "history_pkey" PRIMARY KEY("run","sequence"),
	CONSTRAINT "history_state" CHECK ("state" IN ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'running', 'retrying', 'reconciling', 'cancelling', 'cancelled', 'completed', 'failed', 'timed_out'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."worker_policies" (
	"app" uuid PRIMARY KEY,
	"state" text NOT NULL,
	"concurrency" integer NOT NULL,
	"capacity" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"timezone" text NOT NULL,
	"revision" integer NOT NULL,
	CONSTRAINT "worker_policies_state" CHECK ("state" IN ('active', 'paused', 'draining', 'stopped'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."reports" (
	"run" uuid PRIMARY KEY,
	"resource" uuid NOT NULL,
	"published" bigint,
	"compensated" bigint
);
--> statement-breakpoint
CREATE TABLE "workflows"."runs" (
	"installation_revision" integer,
	"restore_generation" integer DEFAULT 1 NOT NULL,
	"journaled" boolean DEFAULT false NOT NULL,
	"originating_span" text,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"job" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"principal" text NOT NULL,
	"environment" text DEFAULT 'private' NOT NULL,
	"grant" uuid,
	"binding" uuid,
	"credential" uuid,
	"binding_revision" integer,
	"target" uuid,
	"key" text NOT NULL,
	"digest" text NOT NULL,
	"input" jsonb NOT NULL,
	"parent" uuid,
	"status" text NOT NULL,
	"priority" integer DEFAULT 2 NOT NULL,
	"generation" integer DEFAULT 1 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"created" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"deadline" bigint NOT NULL,
	"due" bigint NOT NULL,
	"dispatched" text,
	"progress" integer DEFAULT 0 NOT NULL,
	"sequence" integer DEFAULT 0 NOT NULL,
	"checkpoint" jsonb,
	"output" jsonb,
	"failure" text,
	"failure_message" text,
	CONSTRAINT "runs_app_principal_job_key_unique" UNIQUE("app","principal","job","key"),
	CONSTRAINT "runs_environment" CHECK ("environment" IN ('private', 'demo')),
	CONSTRAINT "runs_status" CHECK ("status" IN ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'running', 'retrying', 'reconciling', 'cancelling', 'cancelled', 'completed', 'failed', 'timed_out'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."steps" (
	"run" uuid,
	"name" text,
	"mode" text NOT NULL,
	"digest" text NOT NULL,
	"generation" integer NOT NULL,
	"attempts" integer NOT NULL,
	"state" text NOT NULL,
	"due" bigint,
	"updated" bigint NOT NULL,
	"result" jsonb,
	CONSTRAINT "steps_pkey" PRIMARY KEY("run","name"),
	CONSTRAINT "steps_mode" CHECK ("mode" IN ('safe', 'external', 'deduplicated', 'delay')),
	CONSTRAINT "steps_state" CHECK ("state" IN ('started', 'completed', 'delayed', 'retryable', 'uncertain', 'cancelled', 'refused'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."tool_flows" (
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"name" text NOT NULL,
	"credential" uuid NOT NULL,
	"steps" jsonb NOT NULL,
	"trigger" jsonb NOT NULL,
	"on_failure" text NOT NULL,
	"enabled" boolean NOT NULL,
	"since" bigint NOT NULL,
	"cursor" bigint NOT NULL,
	"next_at" bigint,
	CONSTRAINT "tool_flows_on_failure" CHECK ("on_failure" IN ('pause', 'continue'))
);
--> statement-breakpoint
CREATE TABLE "workflows"."tool_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"flow" uuid NOT NULL,
	"key" text NOT NULL,
	"step" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'ready' NOT NULL,
	"reason" text,
	"receipts" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"updated" bigint NOT NULL,
	CONSTRAINT "tool_runs_flow_key_unique" UNIQUE("flow","key"),
	CONSTRAINT "tool_runs_status" CHECK ("status" IN ('ready', 'pending', 'running', 'completed', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "core"."security_limits" (
	"bucket" text PRIMARY KEY,
	"until" bigint NOT NULL,
	"used" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storage"."moves" (
	"id" uuid PRIMARY KEY,
	"blob_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_key" text NOT NULL,
	"destination" text NOT NULL,
	"destination_key" text NOT NULL,
	"state" text NOT NULL,
	"created_at" bigint NOT NULL,
	"retain_until" bigint,
	CONSTRAINT "moves_state" CHECK ("state" IN ('copying', 'switched', 'rolledBack', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "storage"."recovery_pins" (
	"id" uuid PRIMARY KEY,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "storage"."placement" (
	"id" text PRIMARY KEY,
	"destination" text NOT NULL,
	"state" text NOT NULL,
	"revision" uuid NOT NULL,
	"blocked_until" bigint,
	"reason" text,
	CONSTRAINT "placement_destination" CHECK ("destination" IN ('local', 'primary')),
	CONSTRAINT "placement_state" CHECK ("state" IN ('moving', 'failed', 'ready'))
);
--> statement-breakpoint
CREATE TABLE "storage"."blobs" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" uuid NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"location" text NOT NULL,
	"key" text NOT NULL,
	"created_at" bigint NOT NULL,
	"reclaimed_at" bigint,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."collections" (
	"app" text,
	"owner" uuid,
	"id" uuid,
	"media_types" text[] NOT NULL,
	"limit_bytes" bigint NOT NULL,
	"retention_ms" bigint NOT NULL,
	CONSTRAINT "collections_pkey" PRIMARY KEY("app","owner","id")
);
--> statement-breakpoint
CREATE TABLE "storage"."handoffs" (
	"digest" text PRIMARY KEY,
	"app" text NOT NULL,
	"owner" uuid NOT NULL,
	"object_id" uuid NOT NULL,
	"recipient" text NOT NULL,
	"intent" uuid,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"used_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."native_objects" (
	"app" text,
	"owner" uuid,
	"key" text,
	"bytes" bigint NOT NULL,
	"state" text DEFAULT 'live' NOT NULL,
	"revision" uuid DEFAULT gen_random_uuid() NOT NULL,
	"reserved_at" bigint NOT NULL,
	CONSTRAINT "native_objects_pkey" PRIMARY KEY("app","owner","key"),
	CONSTRAINT "native_objects_state" CHECK ("state" IN ('pending', 'live', 'deleting'))
);
--> statement-breakpoint
CREATE TABLE "storage"."objects" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" uuid NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"previous_id" uuid,
	"source_id" uuid,
	"variant" text,
	"collection_id" uuid,
	"blob_id" uuid NOT NULL,
	"root_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."processing_jobs" (
	"app" text NOT NULL,
	"owner" uuid NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"object_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"kind" text NOT NULL,
	"implementation" text NOT NULL,
	"units" bigint NOT NULL,
	"consent" boolean NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"state" text NOT NULL,
	"output" text,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "processing_jobs_kind" CHECK ("kind" IN ('scan', 'metadata', 'thumbnail', 'pdf', 'ocr', 'derivative')),
	CONSTRAINT "processing_jobs_state" CHECK ("state" IN ('running', 'completed', 'retry', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "storage"."quotas" (
	"app" text,
	"owner" uuid,
	"limit_bytes" bigint,
	"stored_bytes" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "quotas_pkey" PRIMARY KEY("app","owner")
);
--> statement-breakpoint
CREATE TABLE "storage"."uploads" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" uuid NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"previous_id" uuid,
	"source_id" uuid,
	"variant" text,
	"collection_id" uuid,
	"object_id" uuid NOT NULL UNIQUE,
	"principal" text NOT NULL,
	"drop_id" uuid,
	"key_digest" text NOT NULL,
	"request_digest" text NOT NULL,
	"temporary" boolean NOT NULL,
	"location" text NOT NULL,
	"key" text NOT NULL,
	"provider_id" text,
	"candidate_key" text,
	"part_size" bigint NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"state" text NOT NULL,
	"cleaned_at" bigint,
	CONSTRAINT "uploads_state" CHECK ("state" IN ('pending', 'completed', 'failed', 'expired', 'aborted'))
);
--> statement-breakpoint
CREATE INDEX "idempotency_created" ON "core"."idempotency" ("created_at");--> statement-breakpoint
CREATE INDEX "devices_pair_until" ON "core"."devices" ("pair_until");--> statement-breakpoint
CREATE INDEX "devices_installation" ON "core"."devices" ("installation");--> statement-breakpoint
CREATE INDEX "invitations_recipient" ON "core"."invitations" ("guest_id","app");--> statement-breakpoint
CREATE INDEX "workspace_recipient" ON "core"."workspace_grants" ("guest","installation","expires");--> statement-breakpoint
CREATE INDEX "workspace_grants_installation" ON "core"."workspace_grants" ("installation");--> statement-breakpoint
CREATE INDEX "passkey_expiration" ON "core"."passkey_challenges" ("expires_at");--> statement-breakpoint
CREATE INDEX "passkeys_subject" ON "core"."passkeys" ("subject");--> statement-breakpoint
CREATE INDEX "credential_activity" ON "core"."identity_audit" ("target","action","at");--> statement-breakpoint
CREATE INDEX "identity_audit_page" ON "core"."identity_audit" ("at","id");--> statement-breakpoint
CREATE INDEX "session_families_expiry" ON "core"."session_families" ("expires_at");--> statement-breakpoint
CREATE INDEX "session_families_subject" ON "core"."session_families" ("kind","subject");--> statement-breakpoint
CREATE INDEX "authorization_codes_family" ON "core"."authorization_codes" ("family");--> statement-breakpoint
CREATE INDEX "session_family" ON "core"."app_sessions" ("family");--> statement-breakpoint
CREATE INDEX "app_sessions_workspace_grant" ON "core"."app_sessions" ("workspace_grant");--> statement-breakpoint
CREATE INDEX "share_sessions_expiry" ON "core"."share_sessions" ("expires_at");--> statement-breakpoint
CREATE INDEX "share_sessions_share_id" ON "core"."share_sessions" ("share_id");--> statement-breakpoint
CREATE INDEX "share_uploads_reference" ON "core"."share_uploads" ("share_id");--> statement-breakpoint
CREATE INDEX "share_source" ON "core"."shares" ("app","resource_name","resource_id");--> statement-breakpoint
CREATE INDEX "app_links_granted" ON "core"."app_links" ("provider","kind","name","version") WHERE "state" = 'granted';--> statement-breakpoint
CREATE INDEX "installation_history_lookup" ON "core"."installation_history" ("installation","at");--> statement-breakpoint
CREATE INDEX "installation_history_at" ON "core"."installation_history" ("at");--> statement-breakpoint
CREATE INDEX "intent_expiry" ON "core"."intents" ("expires_at");--> statement-breakpoint
CREATE INDEX "intent_source" ON "core"."intents" ("source");--> statement-breakpoint
CREATE INDEX "intent_handler" ON "core"."intents" ("handler");--> statement-breakpoint
CREATE INDEX "search_scope" ON "search"."documents" ("owner","app","kind");--> statement-breakpoint
CREATE INDEX "search_terms" ON "search"."documents" USING gin (to_tsvector('english', "title" || ' ' || "body"));--> statement-breakpoint
CREATE INDEX "search_title" ON "search"."documents" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "embedding_queue_app_kind_id" ON "search"."embedding_queue" ("app","kind","id");--> statement-breakpoint
CREATE INDEX "embedding_queue_due" ON "search"."embedding_queue" ("model","due") WHERE "attempts" < 5;--> statement-breakpoint
CREATE INDEX "embeddings_app_kind_id" ON "search"."embeddings" ("app","kind","id");--> statement-breakpoint
CREATE INDEX "embeddings_model_dimension" ON "search"."embeddings" ("model","dimension");--> statement-breakpoint
CREATE INDEX "embeddings_hnsw_384" ON "search"."embeddings" USING hnsw ((embedding::vector(384)) vector_cosine_ops) WHERE dimension = 384;--> statement-breakpoint
CREATE INDEX "embeddings_hnsw_768" ON "search"."embeddings" USING hnsw ((embedding::vector(768)) vector_cosine_ops) WHERE dimension = 768;--> statement-breakpoint
CREATE INDEX "embeddings_hnsw_1024" ON "search"."embeddings" USING hnsw ((embedding::vector(1024)) vector_cosine_ops) WHERE dimension = 1024;--> statement-breakpoint
CREATE INDEX "embeddings_hnsw_1536" ON "search"."embeddings" USING hnsw ((embedding::vector(1536)) vector_cosine_ops) WHERE dimension = 1536;--> statement-breakpoint
CREATE INDEX "links_target" ON "search"."links" ("target_app","target_kind","target_id","owner");--> statement-breakpoint
CREATE UNIQUE INDEX "models_one_active" ON "search"."models" ("purpose") WHERE "purpose" = 'search' AND "state" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "models_one_building" ON "search"."models" ("purpose") WHERE "purpose" = 'search' AND "state" = 'building';--> statement-breakpoint
CREATE INDEX "audit_at" ON "events"."audit" ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "automation_once" ON "events"."automations" ("rule","event");--> statement-breakpoint
CREATE INDEX "automation_due" ON "events"."automations" ("state","due");--> statement-breakpoint
CREATE INDEX "automation_event" ON "events"."automations" ("event");--> statement-breakpoint
CREATE INDEX "delivery_due" ON "events"."deliveries" ("subscriber","state","due");--> statement-breakpoint
CREATE INDEX "event_resource" ON "events"."outbox" ("app","resource","resource_id","revision");--> statement-breakpoint
CREATE INDEX "event_page" ON "events"."outbox" ("occurred","id");--> statement-breakpoint
CREATE INDEX "event_topic" ON "events"."outbox" ("app","name","version","occurred","id");--> statement-breakpoint
CREATE INDEX "publication_event" ON "events"."publications" ("event");--> statement-breakpoint
CREATE INDEX "rule_trigger" ON "events"."rules" ("source","topic","version");--> statement-breakpoint
CREATE INDEX "api_client_owner" ON "integrations"."api_clients" ("owner","callback");--> statement-breakpoint
CREATE INDEX "api_clients_credential" ON "integrations"."api_clients" ("credential");--> statement-breakpoint
CREATE INDEX "authorizations_reconnect" ON "integrations"."authorizations" ("reconnect");--> statement-breakpoint
CREATE UNIQUE INDEX "binding_slot" ON "integrations"."bindings" ("owner","app","environment","slot");--> statement-breakpoint
CREATE INDEX "bindings_connection" ON "integrations"."bindings" ("connection");--> statement-breakpoint
CREATE INDEX "account_subject" ON "integrations"."connections" ("owner","provider","origin","subject");--> statement-breakpoint
CREATE INDEX "connections_credential" ON "integrations"."connections" ("credential");--> statement-breakpoint
CREATE INDEX "connections_oauth_client" ON "integrations"."connections" ("oauth_client");--> statement-breakpoint
CREATE UNIQUE INDEX "execution_key" ON "integrations"."executions" ("owner","app","key");--> statement-breakpoint
CREATE INDEX "execution_budget" ON "integrations"."executions" ("connection","updated");--> statement-breakpoint
CREATE INDEX "execution_history" ON "integrations"."executions" ("owner","started");--> statement-breakpoint
CREATE INDEX "executions_binding" ON "integrations"."executions" ("binding");--> statement-breakpoint
CREATE INDEX "executions_finished" ON "integrations"."executions" ("updated") WHERE "state" NOT IN ('pending', 'approved', 'running');--> statement-breakpoint
CREATE INDEX "setups_app" ON "integrations"."setups" ("app");--> statement-breakpoint
CREATE INDEX "sync_due" ON "integrations"."syncs" ("state","due");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_binding" ON "integrations"."syncs" ("binding","revision","operation");--> statement-breakpoint
CREATE INDEX "syncs_input" ON "integrations"."syncs" ("input");--> statement-breakpoint
CREATE INDEX "syncs_cursor" ON "integrations"."syncs" ("cursor");--> statement-breakpoint
CREATE INDEX "syncs_result" ON "integrations"."syncs" ("result");--> statement-breakpoint
CREATE UNIQUE INDEX "tool_package_digest" ON "integrations"."tool_packages" ("owner","digest");--> statement-breakpoint
CREATE UNIQUE INDEX "hook_delivery" ON "webhooks"."deliveries" ("endpoint","event");--> statement-breakpoint
CREATE INDEX "hook_due" ON "webhooks"."deliveries" ("state","due");--> statement-breakpoint
CREATE INDEX "hook_history" ON "webhooks"."deliveries" ("endpoint","created");--> statement-breakpoint
CREATE INDEX "deliveries_finished" ON "webhooks"."deliveries" ("created") WHERE "state" IN ('accepted', 'failed', 'unknown');--> statement-breakpoint
CREATE INDEX "hook_owner" ON "webhooks"."endpoints" ("owner");--> statement-breakpoint
CREATE INDEX "hook_source" ON "webhooks"."endpoints" ("connection");--> statement-breakpoint
CREATE INDEX "hook_app" ON "webhooks"."endpoints" ("app","enabled");--> statement-breakpoint
CREATE INDEX "endpoints_credential" ON "webhooks"."endpoints" ("credential");--> statement-breakpoint
CREATE UNIQUE INDEX "hook_receipt" ON "webhooks"."receipts" ("provider","connection","delivery");--> statement-breakpoint
CREATE INDEX "hook_received" ON "webhooks"."receipts" ("endpoint","received");--> statement-breakpoint
CREATE INDEX "receipts_connection" ON "webhooks"."receipts" ("connection");--> statement-breakpoint
CREATE INDEX "receipts_received" ON "webhooks"."receipts" ("received");--> statement-breakpoint
CREATE INDEX "channel_owner" ON "notifications"."channels" ("owner","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "channel_address" ON "notifications"."channels" ("owner","fingerprint");--> statement-breakpoint
CREATE INDEX "channels_credential" ON "notifications"."channels" ("credential");--> statement-breakpoint
CREATE INDEX "channels_link" ON "notifications"."channels" ("link");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_destination" ON "notifications"."deliveries" ("occurrence","channel");--> statement-breakpoint
CREATE INDEX "notification_due" ON "notifications"."deliveries" ("state","due");--> statement-breakpoint
CREATE INDEX "deliveries_channel" ON "notifications"."deliveries" ("channel");--> statement-breakpoint
CREATE INDEX "deliveries_batch" ON "notifications"."deliveries" ("batch");--> statement-breakpoint
CREATE UNIQUE INDEX "inbox_group" ON "notifications"."inbox" ("owner","app","category","group_key");--> statement-breakpoint
CREATE INDEX "inbox_page" ON "notifications"."inbox" ("owner","updated","id");--> statement-breakpoint
CREATE INDEX "telegram_interaction_expiry" ON "notifications"."telegram_interactions" ("expires");--> statement-breakpoint
CREATE INDEX "telegram_interactions_link" ON "notifications"."telegram_interactions" ("link");--> statement-breakpoint
CREATE INDEX "telegram_interactions_app" ON "notifications"."telegram_interactions" ("app");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_once" ON "notifications"."occurrences" ("owner","app","dedupe");--> statement-breakpoint
CREATE INDEX "inbox_history" ON "notifications"."occurrences" ("item","at");--> statement-breakpoint
CREATE INDEX "occurrences_at" ON "notifications"."occurrences" ("at");--> statement-breakpoint
CREATE INDEX "receipts_finished" ON "notifications"."receipts" ("finished");--> statement-breakpoint
CREATE INDEX "receipts_channel" ON "notifications"."receipts" ("channel");--> statement-breakpoint
CREATE INDEX "telegram_update_expiry" ON "notifications"."telegram_updates" ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_model" ON "knowledge"."indexes" ("owner","environment","app","model");--> statement-breakpoint
CREATE UNIQUE INDEX "connection_name" ON "ai"."connections" ("owner","environment","name");--> statement-breakpoint
CREATE UNIQUE INDEX "budget_scope" ON "ai"."limits" ("owner","environment","key");--> statement-breakpoint
CREATE UNIQUE INDEX "model_revision" ON "ai"."profiles" ("owner","environment","name","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "invocation_attempt" ON "ai"."requests" ("owner","environment","app","key","attempt");--> statement-breakpoint
CREATE INDEX "usage_period" ON "ai"."requests" ("owner","environment","started");--> statement-breakpoint
CREATE INDEX "requests_finished" ON "ai"."requests" ("finished");--> statement-breakpoint
CREATE INDEX "requests_unsettled" ON "ai"."requests" ("owner","environment") WHERE ("cost" is null);--> statement-breakpoint
CREATE INDEX "usage_days_day" ON "ai"."usage_days" ("day");--> statement-breakpoint
CREATE UNIQUE INDEX "instruction_revision" ON "library"."instructions" ("owner","environment","kind","name","revision");--> statement-breakpoint
CREATE INDEX "memory_scope" ON "library"."memories" ("owner","environment","app");--> statement-breakpoint
CREATE INDEX "memories_reference" ON "library"."memories" ("reference");--> statement-breakpoint
CREATE INDEX "agent_owner" ON "agents"."definitions" ("owner","app","active");--> statement-breakpoint
CREATE INDEX "agent_wake" ON "agents"."definitions" ("next");--> statement-breakpoint
CREATE INDEX "agent_event" ON "agents"."definitions" ("app",("policy"->>'event')) WHERE "active";--> statement-breakpoint
CREATE INDEX "agent_pending_event" ON "agents"."pending_events" ("event");--> statement-breakpoint
CREATE INDEX "agent_queue" ON "agents"."runs" ("status","due");--> statement-breakpoint
CREATE INDEX "agent_children" ON "agents"."runs" ("parent");--> statement-breakpoint
CREATE INDEX "agent_runs_agent" ON "agents"."runs" ("agent","revision");--> statement-breakpoint
CREATE INDEX "agent_runs_state" ON "agents"."runs" ("state");--> statement-breakpoint
CREATE INDEX "agent_runs_receipt" ON "agents"."runs" ("receipt");--> statement-breakpoint
CREATE INDEX "agent_runs_call" ON "agents"."runs" ("call");--> statement-breakpoint
CREATE INDEX "agent_history" ON "agents"."runs" ("owner","created");--> statement-breakpoint
CREATE INDEX "agent_runs_sealed" ON "agents"."runs" ("expires") WHERE "state" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "mcp_owner" ON "mcp"."clients" ("owner");--> statement-breakpoint
CREATE INDEX "grants_binding" ON "mcp"."grants" ("binding");--> statement-breakpoint
CREATE INDEX "mcp_activity_client" ON "mcp"."invocations" ("client","started");--> statement-breakpoint
CREATE INDEX "invocations_started" ON "mcp"."invocations" ("started");--> statement-breakpoint
CREATE INDEX "invocations_binding" ON "mcp"."invocations" ("binding");--> statement-breakpoint
CREATE INDEX "mcp_refresh_client" ON "mcp"."refresh_tokens" ("client");--> statement-breakpoint
CREATE INDEX "mcp_request_expiry" ON "mcp"."requests" ("expires");--> statement-breakpoint
CREATE INDEX "mcp_session_client" ON "mcp"."sessions" ("client");--> statement-breakpoint
CREATE UNIQUE INDEX "occurrence_instant" ON "workflows"."occurrences" ("schedule","revision","scheduled_at");--> statement-breakpoint
CREATE INDEX "occurrence_history" ON "workflows"."occurrences" ("schedule","submitted_at");--> statement-breakpoint
CREATE INDEX "occurrences_run" ON "workflows"."occurrences" ("run");--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_key" ON "workflows"."schedules" ("app","owner","declared","stable_key");--> statement-breakpoint
CREATE INDEX "schedules_due" ON "workflows"."schedules" ("paused","deleted","next_at");--> statement-breakpoint
CREATE INDEX "approvals_open" ON "workflows"."approvals" ("approver","expires") WHERE "decision" IS NULL;--> statement-breakpoint
CREATE INDEX "attempts_open_lease" ON "workflows"."attempts" ("lease") WHERE "finished" IS NULL;--> statement-breakpoint
CREATE INDEX "attempts_open_machine" ON "workflows"."attempts" ("machine") WHERE "finished" IS NULL;--> statement-breakpoint
CREATE INDEX "runs_ready" ON "workflows"."runs" ("status","due");--> statement-breakpoint
CREATE INDEX "runs_scope" ON "workflows"."runs" ("app","created");--> statement-breakpoint
CREATE INDEX "runs_parent" ON "workflows"."runs" ("parent");--> statement-breakpoint
CREATE INDEX "runs_binding" ON "workflows"."runs" ("binding");--> statement-breakpoint
CREATE INDEX "runs_credential" ON "workflows"."runs" ("credential");--> statement-breakpoint
CREATE INDEX "runs_active" ON "workflows"."runs" ("app","status","due") WHERE "status" NOT IN ('completed', 'failed', 'cancelled', 'timed_out');--> statement-breakpoint
CREATE INDEX "runs_finished" ON "workflows"."runs" ("updated") WHERE "status" IN ('completed', 'failed', 'cancelled', 'timed_out');--> statement-breakpoint
CREATE INDEX "runs_recent" ON "workflows"."runs" ("updated","id");--> statement-breakpoint
CREATE INDEX "runs_event_proof" ON "workflows"."runs" ("app","status") WHERE "checkpoint"->>'_tag' = 'EventProof';--> statement-breakpoint
CREATE INDEX "tool_flows_credential" ON "workflows"."tool_flows" ("credential");--> statement-breakpoint
CREATE INDEX "tool_runs_ready" ON "workflows"."tool_runs" ("status","updated");--> statement-breakpoint
CREATE INDEX "move_blob" ON "storage"."moves" ("blob_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "blob_content" ON "storage"."blobs" ("app","owner","sha256","bytes") WHERE "deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "blob_location" ON "storage"."blobs" ("location","key");--> statement-breakpoint
CREATE INDEX "blob_reclaim" ON "storage"."blobs" ("deleted_at") WHERE "reclaimed_at" is null and "deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "blob_purge" ON "storage"."blobs" ("reclaimed_at") WHERE "reclaimed_at" is not null;--> statement-breakpoint
CREATE INDEX "handoff_expiry" ON "storage"."handoffs" ("expires_at");--> statement-breakpoint
CREATE INDEX "handoff_object" ON "storage"."handoffs" ("object_id");--> statement-breakpoint
CREATE UNIQUE INDEX "handoff_intent" ON "storage"."handoffs" ("intent");--> statement-breakpoint
CREATE INDEX "native_pending" ON "storage"."native_objects" ("reserved_at") WHERE "state" = 'pending';--> statement-breakpoint
CREATE INDEX "objects_previous_id" ON "storage"."objects" ("previous_id");--> statement-breakpoint
CREATE UNIQUE INDEX "object_version" ON "storage"."objects" ("root_id","version");--> statement-breakpoint
CREATE INDEX "object_usage" ON "storage"."objects" ("app","owner","deleted_at");--> statement-breakpoint
CREATE INDEX "object_expiry" ON "storage"."objects" ("expires_at") WHERE "deleted_at" is null and "expires_at" is not null;--> statement-breakpoint
CREATE INDEX "object_purge" ON "storage"."objects" ("deleted_at") WHERE "deleted_at" is not null;--> statement-breakpoint
CREATE INDEX "object_blob" ON "storage"."objects" ("blob_id");--> statement-breakpoint
CREATE INDEX "object_derivatives" ON "storage"."objects" ("source_id","variant");--> statement-breakpoint
CREATE INDEX "object_collection" ON "storage"."objects" ("collection_id");--> statement-breakpoint
CREATE INDEX "object_page" ON "storage"."objects" ("collection_id","created_at" DESC NULLS LAST,"id") WHERE "deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "processing_input" ON "storage"."processing_jobs" ("object_id","kind","implementation");--> statement-breakpoint
CREATE UNIQUE INDEX "upload_retry" ON "storage"."uploads" ("app","owner","principal","key_digest") WHERE "state" in ('pending', 'completed');--> statement-breakpoint
CREATE INDEX "upload_expiry" ON "storage"."uploads" ("state","expires_at");--> statement-breakpoint
CREATE INDEX "upload_cleanup" ON "storage"."uploads" ("expires_at") WHERE "cleaned_at" is null;--> statement-breakpoint
CREATE INDEX "upload_held" ON "storage"."uploads" ("app","owner") WHERE "state" = 'pending';--> statement-breakpoint
CREATE INDEX "upload_drop" ON "storage"."uploads" ("drop_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "upload_location" ON "storage"."uploads" ("location","key");--> statement-breakpoint
CREATE INDEX "upload_candidate" ON "storage"."uploads" ("candidate_key");--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD CONSTRAINT "invitations_guest_id_guests_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "core"."guests"("id");--> statement-breakpoint
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_id_invitations_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."invitations"("id");--> statement-breakpoint
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_guest_guests_id_fkey" FOREIGN KEY ("guest") REFERENCES "core"."guests"("id");--> statement-breakpoint
ALTER TABLE "core"."authorization_codes" ADD CONSTRAINT "authorization_codes_family_session_families_id_fkey" FOREIGN KEY ("family") REFERENCES "core"."session_families"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."app_sessions" ADD CONSTRAINT "app_sessions_family_session_families_id_fkey" FOREIGN KEY ("family") REFERENCES "core"."session_families"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."app_sessions" ADD CONSTRAINT "app_sessions_workspace_grant_workspace_grants_id_fkey" FOREIGN KEY ("workspace_grant") REFERENCES "core"."workspace_grants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."share_sessions" ADD CONSTRAINT "share_sessions_share_id_shares_id_fkey" FOREIGN KEY ("share_id") REFERENCES "core"."shares"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."share_uploads" ADD CONSTRAINT "share_uploads_share_id_shares_id_fkey" FOREIGN KEY ("share_id") REFERENCES "core"."shares"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."app_links" ADD CONSTRAINT "app_links_caller_installations_id_fkey" FOREIGN KEY ("caller") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."intents" ADD CONSTRAINT "intents_source_installations_id_fkey" FOREIGN KEY ("source") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."intents" ADD CONSTRAINT "intents_handler_installations_id_fkey" FOREIGN KEY ("handler") REFERENCES "core"."installations"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "core"."installation_operations" ADD CONSTRAINT "installation_operations_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "search"."embedding_queue" ADD CONSTRAINT "embedding_queue_model_models_key_fkey" FOREIGN KEY ("model") REFERENCES "search"."models"("key") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "search"."embedding_queue" ADD CONSTRAINT "embedding_queue_app_kind_id_documents_app_kind_id_fkey" FOREIGN KEY ("app","kind","id") REFERENCES "search"."documents"("app","kind","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "search"."embeddings" ADD CONSTRAINT "embeddings_app_kind_id_documents_app_kind_id_fkey" FOREIGN KEY ("app","kind","id") REFERENCES "search"."documents"("app","kind","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "search"."embeddings" ADD CONSTRAINT "embeddings_model" FOREIGN KEY ("model","dimension") REFERENCES "search"."models"("key","dimension") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "search"."links" ADD CONSTRAINT "links_app_kind_id_documents_app_kind_id_fkey" FOREIGN KEY ("app","kind","id") REFERENCES "search"."documents"("app","kind","id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "events"."automations" ADD CONSTRAINT "automations_rule_rules_id_fkey" FOREIGN KEY ("rule") REFERENCES "events"."rules"("id");--> statement-breakpoint
ALTER TABLE "events"."automations" ADD CONSTRAINT "automations_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "events"."publications" ADD CONSTRAINT "publications_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."receipts" ADD CONSTRAINT "receipts_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."receipts" ADD CONSTRAINT "receipts_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "integrations"."api_clients" ADD CONSTRAINT "api_clients_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."authorizations" ADD CONSTRAINT "authorizations_reconnect_connections_id_fkey" FOREIGN KEY ("reconnect") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."bindings" ADD CONSTRAINT "bindings_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."call_windows" ADD CONSTRAINT "call_windows_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_oauth_client_api_clients_id_fkey" FOREIGN KEY ("oauth_client") REFERENCES "integrations"."api_clients"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."grants" ADD CONSTRAINT "grants_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."setups" ADD CONSTRAINT "setups_app_installations_id_fkey" FOREIGN KEY ("app") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_input_credentials_id_fkey" FOREIGN KEY ("input") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_cursor_credentials_id_fkey" FOREIGN KEY ("cursor") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_result_credentials_id_fkey" FOREIGN KEY ("result") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."targets" ADD CONSTRAINT "targets_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."attempts" ADD CONSTRAINT "attempts_delivery_deliveries_id_fkey" FOREIGN KEY ("delivery") REFERENCES "webhooks"."deliveries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhooks"."deliveries" ADD CONSTRAINT "deliveries_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "notifications"."challenges" ADD CONSTRAINT "challenges_invitation_invitations_id_fkey" FOREIGN KEY ("invitation") REFERENCES "core"."invitations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."challenges" ADD CONSTRAINT "challenges_destination_credentials_id_fkey" FOREIGN KEY ("destination") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD CONSTRAINT "channels_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD CONSTRAINT "channels_link_telegram_links_id_fkey" FOREIGN KEY ("link") REFERENCES "notifications"."telegram_links"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_occurrence_occurrences_id_fkey" FOREIGN KEY ("occurrence") REFERENCES "notifications"."occurrences"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_channel_channels_id_fkey" FOREIGN KEY ("channel") REFERENCES "notifications"."channels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_batch_receipts_batch_fkey" FOREIGN KEY ("batch") REFERENCES "notifications"."receipts"("batch") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notifications"."telegram_interactions" ADD CONSTRAINT "telegram_interactions_link_telegram_links_id_fkey" FOREIGN KEY ("link") REFERENCES "notifications"."telegram_links"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."telegram_interactions" ADD CONSTRAINT "telegram_interactions_app_installations_id_fkey" FOREIGN KEY ("app") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications"."occurrences" ADD CONSTRAINT "occurrences_item_inbox_id_fkey" FOREIGN KEY ("item") REFERENCES "notifications"."inbox"("id");--> statement-breakpoint
ALTER TABLE "notifications"."receipts" ADD CONSTRAINT "receipts_channel_channels_id_fkey" FOREIGN KEY ("channel") REFERENCES "notifications"."channels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ai"."connections" ADD CONSTRAINT "connections_id_credentials_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."credentials"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "library"."memories" ADD CONSTRAINT "memories_reference_credentials_id_fkey" FOREIGN KEY ("reference") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "agents"."pending_events" ADD CONSTRAINT "pending_events_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agents"."pending_events" ADD CONSTRAINT "pending_events_agent_revision_definitions_id_revision_fkey" FOREIGN KEY ("agent","revision") REFERENCES "agents"."definitions"("id","revision");--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_parent_runs_id_fkey" FOREIGN KEY ("parent") REFERENCES "agents"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_state_credentials_id_fkey" FOREIGN KEY ("state") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_receipt_executions_id_fkey" FOREIGN KEY ("receipt") REFERENCES "integrations"."executions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_call_runs_id_fkey" FOREIGN KEY ("call") REFERENCES "workflows"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_agent_revision_definitions_id_revision_fkey" FOREIGN KEY ("agent","revision") REFERENCES "agents"."definitions"("id","revision");--> statement-breakpoint
ALTER TABLE "agents"."steps" ADD CONSTRAINT "steps_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "agents"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."grants" ADD CONSTRAINT "grants_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."grants" ADD CONSTRAINT "grants_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD CONSTRAINT "invocations_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD CONSTRAINT "invocations_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "mcp"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "mcp"."sessions" ADD CONSTRAINT "sessions_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."machines" ADD CONSTRAINT "machines_id_devices_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."devices"("id");--> statement-breakpoint
ALTER TABLE "workflows"."occurrences" ADD CONSTRAINT "occurrences_schedule_schedules_id_fkey" FOREIGN KEY ("schedule") REFERENCES "workflows"."schedules"("id");--> statement-breakpoint
ALTER TABLE "workflows"."occurrences" ADD CONSTRAINT "occurrences_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."approvals" ADD CONSTRAINT "approvals_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."attempts" ADD CONSTRAINT "attempts_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."history" ADD CONSTRAINT "history_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."worker_policies" ADD CONSTRAINT "worker_policies_app_installations_id_fkey" FOREIGN KEY ("app") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."reports" ADD CONSTRAINT "reports_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_grant_invitations_id_fkey" FOREIGN KEY ("grant") REFERENCES "core"."invitations"("id");--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD CONSTRAINT "runs_parent_runs_id_fkey" FOREIGN KEY ("parent") REFERENCES "workflows"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "workflows"."steps" ADD CONSTRAINT "steps_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."tool_flows" ADD CONSTRAINT "tool_flows_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "workflows"."tool_runs" ADD CONSTRAINT "tool_runs_flow_tool_flows_id_fkey" FOREIGN KEY ("flow") REFERENCES "workflows"."tool_flows"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."moves" ADD CONSTRAINT "moves_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."handoffs" ADD CONSTRAINT "handoffs_object_id_objects_id_fkey" FOREIGN KEY ("object_id") REFERENCES "storage"."objects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_source_id_objects_id_fkey" FOREIGN KEY ("source_id") REFERENCES "storage"."objects"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_previous_id_objects_id_fkey" FOREIGN KEY ("previous_id") REFERENCES "storage"."objects"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "storage"."processing_jobs" ADD CONSTRAINT "processing_jobs_object_id_objects_id_fkey" FOREIGN KEY ("object_id") REFERENCES "storage"."objects"("id") ON DELETE CASCADE;
--> statement-breakpoint
-- Hand-written part of the Core baseline. `pnpm db:baseline` appends this file to the migration drizzle-kit generates
-- from the schemas in drizzle.config.ts. Keep only what Drizzle cannot express, and create each object after
-- everything it references. Plain SQL bodies are checked when created, PL/pgSQL bodies when first run.

-- Drizzle cannot declare these keys: @envoyos/identity cannot import `installations` from @envoyos/applications, which
-- depends on it. Deleting an installation removes its guest grants and paired devices.
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "core"."devices" ADD CONSTRAINT "devices_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;
--> statement-breakpoint

-- Drizzle has no seed rows. Events need their subscribers and routes before the first publish. Records.test.ts keeps
-- the routes equal to `lifecycle` in core/events/src/Lifecycle.ts.
INSERT INTO events.subscribers (id, capacity, retries) VALUES
  ('live', 16, 3),
  ('search', 4, 5),
  ('search.rebuild', 2, 3),
  ('webhooks', 4, 5),
  ('inbox', 4, 5),
  ('apps', 8, 10);
--> statement-breakpoint
INSERT INTO events.routes (name, resource, search, webhooks, inbox) VALUES
  ('agent.run.updated', 'agent', false, true, false),
  ('notification.created', 'notification', false, false, false),
  ('notification.updated', 'notification', false, false, false),
  ('webhook.received', 'webhook', false, true, false),
  ('connection.created', 'connection', false, true, false),
  ('connection.updated', 'connection', false, true, false),
  ('connection.disconnected', 'connection', false, true, false),
  ('connection.health', 'connection', false, true, false),
  ('binding.changed', 'binding', false, true, false),
  ('integration.completed', 'integration', false, true, false),
  ('integration.failed', 'integration', false, true, true),
  ('integration.approval', 'integration', false, true, true),
  ('sync.updated', 'sync', false, true, false),
  ('widget.updated', 'widget', false, true, false),
  ('application.enabled', 'application', false, true, false),
  ('application.disabled', 'application', false, true, false),
  ('identity.invitation.created', 'invitation', false, false, false),
  ('identity.invitation.accepted', 'invitation', false, false, false),
  ('identity.invitation.revoked', 'invitation', false, false, false),
  ('identity.guest.granted', 'grant', false, false, false),
  ('identity.guest.revoked', 'grant', false, false, false),
  ('identity.device.paired', 'device', false, false, false),
  ('identity.device.revoked', 'device', false, false, false),
  ('sharing.link.created', 'share', false, true, false),
  ('sharing.link.revoked', 'share', false, true, false),
  ('sharing.publication.created', 'public-file', true, true, false),
  ('sharing.publication.withdrawn', 'public-file', true, true, false),
  ('storage.object.created', 'file', true, true, false),
  ('storage.object.updated', 'file', true, true, false),
  ('storage.object.deleted', 'file', true, true, false),
  ('storage.upload.completed', 'upload', false, true, false),
  ('storage.upload.failed', 'upload', false, true, false),
  ('storage.upload.expired', 'upload', false, true, false),
  ('storage.upload.aborted', 'upload', false, true, false),
  ('workflow.run.created', 'run', false, true, false),
  ('workflow.run.started', 'run', false, true, false),
  ('workflow.run.updated', 'run', false, true, false),
  ('workflow.run.completed', 'run', false, true, false),
  ('workflow.run.failed', 'run', false, true, true),
  ('workflow.run.cancelled', 'run', false, true, false),
  ('workflow.run.timed_out', 'run', false, true, false),
  ('workflow.approval.requested', 'approval', false, true, true),
  ('workflow.approval.resolved', 'approval', false, true, false),
  ('workflow.report.published', 'report', true, true, false),
  ('workflow.report.withdrawn', 'report', true, true, false),
  ('machine.paired', 'machine', false, true, false),
  ('machine.online', 'machine', false, true, false),
  ('machine.offline', 'machine', false, true, false),
  ('machine.revoked', 'machine', false, true, false),
  ('settings.updated', 'settings', false, true, false),
  ('fixture.item.created', 'item', true, true, false),
  ('fixture.item.updated', 'item', true, true, false),
  ('fixture.item.deleted', 'item', true, true, false),
  ('demo.resource.created', 'demo', true, false, false),
  ('demo.resource.updated', 'demo', true, false, false),
  ('demo.resource.deleted', 'demo', true, false, false);
--> statement-breakpoint
-- Files start on the local destination. A relocation updates this row.
INSERT INTO storage.placement (id, destination, state, revision) VALUES ('files', 'local', 'ready', gen_random_uuid());
--> statement-breakpoint

-- Drizzle does not manage functions or triggers, so everything below is written by hand.
--
-- Every event goes through events.publish. An event carries the revision its publisher gave, unchanged, because
-- subscribers compare it with the record they reload. Core counts a revision only for an event published with none.
-- Ordering comes from `occurred` and the event id.
CREATE FUNCTION events.publish(p_app text, p_name text, p_resource text, p_id text, p_revision bigint,
  p_trace text DEFAULT NULL, p_correlation uuid DEFAULT NULL, p_causation uuid DEFAULT NULL,
  p_version integer DEFAULT 1, p_subscribers jsonb DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  event_id uuid := gen_random_uuid();
  instant bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  next_revision bigint;
BEGIN
  IF p_subscribers IS NULL THEN
    SELECT CASE WHEN search THEN '["live","search"]'::jsonb ELSE '["live"]'::jsonb END INTO p_subscribers
      FROM events.routes WHERE name = p_name;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Event % has no route', p_name USING ERRCODE = 'foreign_key_violation';
    END IF;
  END IF;
  IF p_revision IS NULL THEN
    INSERT INTO events.revisions AS current (app,resource,resource_id,revision)
      VALUES (p_app,p_resource,p_id,1)
      ON CONFLICT (app,resource,resource_id) DO UPDATE SET revision = current.revision + 1
      RETURNING revision INTO next_revision;
  ELSE
    INSERT INTO events.revisions AS current (app,resource,resource_id,revision)
      VALUES (p_app,p_resource,p_id,p_revision)
      ON CONFLICT (app,resource,resource_id) DO UPDATE SET revision = greatest(current.revision, excluded.revision);
    next_revision := p_revision;
  END IF;
  INSERT INTO events.outbox (id,app,name,resource,resource_id,revision,version,occurred,trace,correlation,causation,payload)
    VALUES (event_id,p_app,p_name,p_resource,p_id,next_revision,p_version,instant,
      coalesce(p_trace,nullif(current_setting('workspace.trace',true),''),replace(event_id::text,'-','')),
      coalesce(p_correlation,event_id),p_causation,jsonb_build_object('id',p_id));
  INSERT INTO events.deliveries(event,subscriber,due)
    SELECT event_id, value, instant FROM jsonb_array_elements_text(p_subscribers);
  RETURN event_id;
END;
$$;
--> statement-breakpoint

-- Core records publish their own changes from row triggers, in the transaction that makes them.
CREATE FUNCTION events.invitation_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.created', 'invitation', NEW.id::text, NULL);
  END IF;
  IF NEW.guest_id IS NOT NULL AND OLD.guest_id IS NULL THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.accepted', 'invitation', NEW.id::text, NULL);
  END IF;
  IF NEW.confirmed AND OLD.confirmed IS NOT TRUE AND NOT NEW.revoked THEN
    PERFORM events.publish(NEW.app, 'identity.guest.granted', 'grant', NEW.id::text, NULL);
  END IF;
  IF NEW.revoked AND OLD.revoked IS NOT TRUE THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.revoked', 'invitation', NEW.id::text, NULL);
    IF OLD.confirmed THEN
      PERFORM events.publish(NEW.app, 'identity.guest.revoked', 'grant', NEW.id::text, NULL);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER invitation_events AFTER INSERT OR UPDATE ON core.invitations
FOR EACH ROW EXECUTE FUNCTION events.invitation_changed();
--> statement-breakpoint
CREATE FUNCTION events.device_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner IS NULL THEN RETURN NULL; END IF;
  IF NEW.revoked AND OLD.revoked IS NOT TRUE THEN
    PERFORM events.publish(NEW.app, 'identity.device.revoked', 'device', NEW.id::text, NULL);
    IF NEW.kind = 'worker' THEN
      PERFORM events.publish(NEW.app, 'machine.revoked', 'machine', NEW.id::text, NULL);
    END IF;
  ELSIF NEW.token_digest IS NOT NULL AND OLD.token_digest IS NULL THEN
    PERFORM events.publish(NEW.app, 'identity.device.paired', 'device', NEW.id::text, NULL);
    IF NEW.kind = 'worker' THEN
      PERFORM events.publish(NEW.app, 'machine.paired', 'machine', NEW.id::text, NULL);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER device_events AFTER INSERT OR UPDATE OF token_digest, revoked ON core.devices
FOR EACH ROW EXECUTE FUNCTION events.device_changed();
--> statement-breakpoint
CREATE FUNCTION events.machine_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF (NEW.advertised > 0) = (COALESCE(OLD.advertised, 0) > 0) THEN RETURN NULL; END IF;
  SELECT app INTO STRICT application FROM core.devices WHERE id = NEW.id;
  PERFORM events.publish(application,
    CASE WHEN NEW.advertised > 0 THEN 'machine.online' ELSE 'machine.offline' END,
    'machine', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER machine_events AFTER INSERT OR UPDATE OF advertised ON workflows.machines
FOR EACH ROW EXECUTE FUNCTION events.machine_changed();
--> statement-breakpoint
CREATE FUNCTION events.share_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.audience = 'public' THEN
    PERFORM events.publish(NEW.app,
      CASE WHEN NEW.revoked_at IS NULL THEN 'sharing.publication.created' ELSE 'sharing.publication.withdrawn' END,
      'public-file', NEW.id::text, NULL);
  ELSE
    PERFORM events.publish(NEW.app,
      CASE WHEN NEW.revoked_at IS NULL THEN 'sharing.link.created' ELSE 'sharing.link.revoked' END,
      'share', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER share_created AFTER INSERT ON core.shares
FOR EACH ROW EXECUTE FUNCTION events.share_changed();
--> statement-breakpoint
CREATE TRIGGER share_withdrawn AFTER UPDATE OF revoked_at ON core.shares
FOR EACH ROW WHEN (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at)
EXECUTE FUNCTION events.share_changed();
--> statement-breakpoint
-- An update or hard delete passes no revision, so Core counts on from the stored one and the event always reads as
-- newer than the record's last.
CREATE FUNCTION events.object_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.deleted_at IS NULL THEN
      PERFORM events.publish(OLD.app, 'storage.object.deleted', 'file', OLD.id::text, NULL);
    END IF;
  ELSIF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    -- Matches the revision the search provider enumerates for a removed file.
    PERFORM events.publish(NEW.app, 'storage.object.deleted', 'file', NEW.id::text, greatest(NEW.created_at + 1, NEW.deleted_at));
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'storage.object.created', 'file', NEW.id::text, greatest(1, NEW.created_at));
  ELSIF NEW IS DISTINCT FROM OLD THEN
    PERFORM events.publish(NEW.app, 'storage.object.updated', 'file', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER object_events AFTER INSERT OR UPDATE OR DELETE ON storage.objects
FOR EACH ROW EXECUTE FUNCTION events.object_changed();
--> statement-breakpoint
CREATE FUNCTION events.upload_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('completed', 'failed', 'expired', 'aborted') AND NEW.state IS DISTINCT FROM OLD.state THEN
    PERFORM events.publish(NEW.app, 'storage.upload.' || NEW.state, 'upload', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER upload_events AFTER INSERT OR UPDATE OF state ON storage.uploads
FOR EACH ROW EXECUTE FUNCTION events.upload_changed();
--> statement-breakpoint
CREATE FUNCTION events.run_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  action text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.sequence = OLD.sequence AND NEW.status = OLD.status THEN RETURN NULL; END IF;
  action := CASE
    WHEN TG_OP = 'INSERT' THEN 'created'
    WHEN NEW.status = 'running' AND OLD.status <> 'running' THEN 'started'
    WHEN NEW.status IN ('completed', 'cancelled', 'failed', 'timed_out') THEN NEW.status
    ELSE 'updated'
  END;
  PERFORM events.publish(NEW.app, 'workflow.run.' || action, 'run', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER run_events AFTER INSERT OR UPDATE OF sequence, status ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.run_changed();
--> statement-breakpoint
CREATE FUNCTION events.approval_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.decision IS NOT DISTINCT FROM OLD.decision THEN RETURN NULL; END IF;
  SELECT app INTO STRICT application FROM workflows.runs WHERE id = NEW.run;
  PERFORM events.publish(application,
    CASE WHEN NEW.decision IS NULL THEN 'workflow.approval.requested' ELSE 'workflow.approval.resolved' END,
    'approval', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER approval_events AFTER INSERT OR UPDATE OF decision ON workflows.approvals
FOR EACH ROW EXECUTE FUNCTION events.approval_changed();
--> statement-breakpoint
CREATE FUNCTION events.report_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF NEW.published IS NOT DISTINCT FROM OLD.published AND NEW.compensated IS NOT DISTINCT FROM OLD.compensated THEN
    RETURN NULL;
  END IF;
  SELECT app INTO STRICT application FROM workflows.runs WHERE id = NEW.run;
  PERFORM events.publish(application,
    CASE WHEN NEW.compensated IS NULL THEN 'workflow.report.published' ELSE 'workflow.report.withdrawn' END,
    'report', NEW.run::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER report_events AFTER INSERT OR UPDATE OF published, compensated ON workflows.reports
FOR EACH ROW EXECUTE FUNCTION events.report_changed();
--> statement-breakpoint

-- Outbox consumers that plan work for each new event.
CREATE FUNCTION events.integration_subscribers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  route events.routes%ROWTYPE;
BEGIN
  SELECT * INTO route FROM events.routes WHERE name = NEW.name;
  IF route.inbox THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'inbox',NEW.occurred);
  END IF;
  IF route.webhooks AND EXISTS (SELECT 1 FROM webhooks.endpoints WHERE enabled AND destination IS NOT NULL
    AND app=NEW.app AND NEW.name=ANY(events) AND since<=NEW.occurred) THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'webhooks',NEW.occurred);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER integration_subscriptions AFTER INSERT ON events.outbox FOR EACH ROW EXECUTE FUNCTION events.integration_subscribers();
--> statement-breakpoint
-- A rule names its source app by manifest id and pins that app's publisher. The event names the installation that
-- published it, so the trigger matches the rule through the installation's id, slug and publisher. A reinstall keeps
-- its rules, and another publisher's app under the same id matches none of them.
CREATE FUNCTION events.plan_automations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Compare as uuid so the lookup uses the primary key. A text comparison scanned storage.objects on every event.
  IF NEW.name = 'storage.object.created' THEN
    IF EXISTS (
      SELECT 1 FROM storage.objects WHERE id = NEW.resource_id::uuid AND app = NEW.app AND source_id IS NOT NULL
    ) THEN RETURN NULL; END IF;
  END IF;

  INSERT INTO events.automations (rule,event,revision,created,due)
    SELECT r.id, NEW.id, r.revision, NEW.occurred, NEW.occurred
    FROM core.installations i
    JOIN events.rules r ON r.source = i.slug AND r.pins -> r.source ->> 'publisher' = i.publisher
    WHERE i.id::text = NEW.app AND r.topic = NEW.name AND r.version = NEW.version AND NOT r.paused
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER plan_automations AFTER INSERT ON events.outbox
FOR EACH ROW EXECUTE FUNCTION events.plan_automations();
--> statement-breakpoint
-- An agent matches no event while the owner has paused all agents or the agent's app, so resuming does not admit the
-- backlog. Dispatch also needs a controls row, so an owner without one matches nothing.
CREATE FUNCTION agents.plan_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO agents.pending_events (agent, revision, occurred, event)
    SELECT d.id, d.revision, NEW.occurred, NEW.id FROM agents.definitions d
    JOIN agents.controls c ON c.owner = d.owner AND NOT c.paused AND NOT (d.app = ANY(c.paused_apps))
    WHERE d.active AND d.app = NEW.app AND d.policy->>'event' = NEW.name;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER plan_agent_events AFTER INSERT ON events.outbox
FOR EACH ROW EXECUTE FUNCTION agents.plan_events();
--> statement-breakpoint

-- Withdrawal clears every row of a withdrawn document: its links, vectors and embedding queue rows. The queue has no
-- foreign key to documents, and a withdrawal updates rather than deletes, so no cascade reaches them. A release that
-- only changes `resources` withdraws the kinds it dropped, not the whole app.
CREATE FUNCTION core.withdraw_projection() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  kept text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM search.embedding_queue WHERE app = OLD.id::text;
    DELETE FROM search.documents WHERE app = OLD.id::text;
    RETURN OLD;
  END IF;
  IF NEW.status <> 'removed'
    AND (OLD.grants ? 'search.index') = (NEW.grants ? 'search.index')
    AND (OLD.grants ? 'search.content') = (NEW.grants ? 'search.content')
    AND (OLD.grants ? 'search.semantic') = (NEW.grants ? 'search.semantic')
  THEN
    IF OLD.release->'manifest'->'resources' IS NOT DISTINCT FROM NEW.release->'manifest'->'resources' THEN
      RETURN NEW;
    END IF;
    SELECT coalesce(array_agg(resource->>'name'), '{}') INTO kept
      FROM jsonb_array_elements(coalesce(NEW.release->'manifest'->'resources', '[]'::jsonb)) AS resource;
  END IF;
  -- `kept` is null when grants or status changed, so every kind is withdrawn. A grant change can reproject the same
  -- revision. An actual deletion must remain final.
  UPDATE search.documents SET deleted=true, title='', body='', digest='', withdrawn=true
    WHERE app=NEW.id::text AND NOT deleted AND (kept IS NULL OR kind <> ALL(kept));
  DELETE FROM search.links WHERE app=NEW.id::text AND (kept IS NULL OR kind <> ALL(kept));
  DELETE FROM search.embeddings WHERE app=NEW.id::text AND (kept IS NULL OR kind <> ALL(kept));
  DELETE FROM search.embedding_queue WHERE app=NEW.id::text AND (kept IS NULL OR kind <> ALL(kept));
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER withdraw_projection AFTER UPDATE OR DELETE ON core.installations
  FOR EACH ROW EXECUTE FUNCTION core.withdraw_projection();
--> statement-breakpoint

-- Wake-ups. Each background task listens on the `envoyos_work` channel and finds its work with a query, so a NOTIFY
-- only shortens its sleep. Without one, new rows wait for the task's own due time or the scheduler's idle ceiling.
-- TG_ARGV[0] names the key.
CREATE FUNCTION events.wake_scheduler() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', TG_ARGV[0]);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON events.automations
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('automations');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON agents.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('agents');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON agents.pending_events
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('agents');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON notifications.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('notifications');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON webhooks.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('webhooks');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON integrations.syncs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('sync');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON search.embedding_queue
FOR EACH STATEMENT EXECUTE FUNCTION events.wake_scheduler('search.embed');
--> statement-breakpoint
CREATE TRIGGER wake_toolflows AFTER INSERT OR UPDATE OF enabled, trigger, next_at ON workflows.tool_flows
FOR EACH STATEMENT EXECUTE FUNCTION events.wake_scheduler('toolflows');
--> statement-breakpoint
-- Queue delivery listens on `workflows.queue` and schedule ticks on `workflows.schedules`. Recovery, sweep and machine
-- expiry keep `workflows`, because any run change can move their next due time. Installation changes wake both
-- schedules and recovery.
CREATE TRIGGER wake_scheduler AFTER INSERT ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows');
--> statement-breakpoint
CREATE TRIGGER wake_queue AFTER INSERT ON workflows.runs
FOR EACH ROW WHEN (NEW.installation_revision IS NULL) EXECUTE FUNCTION events.wake_scheduler('workflows.queue');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT OR UPDATE OF revision ON workflows.schedules
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows.schedules');
--> statement-breakpoint
CREATE FUNCTION workflows.reconcile_schedules() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO workflows.schedule_changes (app) VALUES (COALESCE(NEW.id, OLD.id))
  ON CONFLICT (app) DO UPDATE SET app = EXCLUDED.app;
  PERFORM pg_notify('envoyos_work', 'workflows.schedules');
  PERFORM pg_notify('envoyos_work', 'workflows');
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER reconcile_schedules AFTER INSERT OR DELETE OR UPDATE OF revision, release, status, grants ON core.installations
FOR EACH ROW EXECUTE FUNCTION workflows.reconcile_schedules();
--> statement-breakpoint
-- A run that enters a state a workflows task acts on, or a queued run whose due time moves, changes that task's next
-- due time. Moves into dispatching, running and the terminal states are handled by the worker that made them. Only a
-- host run that becomes deliverable wakes queue delivery.
CREATE FUNCTION workflows.run_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE (new_rows.status <> old_rows.status
        AND new_rows.status NOT IN ('dispatching', 'running', 'cancelled', 'completed', 'failed', 'timed_out'))
      OR (new_rows.due IS DISTINCT FROM old_rows.due AND new_rows.status IN ('queued', 'retrying'))
  ) THEN
    PERFORM pg_notify('envoyos_work', 'workflows');
  END IF;
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.installation_revision IS NULL AND new_rows.status IN ('queued', 'retrying')
      AND (new_rows.status <> old_rows.status OR new_rows.due IS DISTINCT FROM old_rows.due)
  ) THEN
    PERFORM pg_notify('envoyos_work', 'workflows.queue');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_runs AFTER UPDATE ON workflows.runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION workflows.run_changed();
--> statement-breakpoint
-- Installed workers listen on their own installation's key.
CREATE FUNCTION workflows.wake_worker() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'worker:' || NEW.app::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_worker AFTER INSERT OR UPDATE OF status, due ON workflows.runs
FOR EACH ROW WHEN (NEW.installation_revision IS NOT NULL AND NEW.status IN ('waiting_capacity','retrying','completed','failed','cancelled','timed_out'))
EXECUTE FUNCTION workflows.wake_worker();
--> statement-breakpoint
CREATE TRIGGER wake_worker AFTER INSERT OR UPDATE ON workflows.worker_policies
FOR EACH ROW EXECUTE FUNCTION workflows.wake_worker();
--> statement-breakpoint
-- A parked worker claim filters jobs by the installation's grants, so a grant change can release held work.
CREATE FUNCTION workflows.grants_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  woken text;
BEGIN
  FOR woken IN
    SELECT DISTINCT new_rows.id::text FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.grants IS DISTINCT FROM old_rows.grants
  LOOP
    PERFORM pg_notify('envoyos_work', 'worker:' || woken);
  END LOOP;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_worker_grants AFTER UPDATE ON core.installations
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION workflows.grants_changed();
--> statement-breakpoint
CREATE FUNCTION events.wake_subscribers() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  woken text;
BEGIN
  FOR woken IN SELECT DISTINCT subscriber FROM inserted LOOP
    PERFORM pg_notify('envoyos_work', 'events:' || woken);
  END LOOP;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_subscribers AFTER INSERT ON events.deliveries
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION events.wake_subscribers();
--> statement-breakpoint
-- A paused subscriber has no due time and a draining one only waits for claims, so a mode change moves its next pass.
CREATE FUNCTION events.subscriber_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  woken text;
BEGIN
  FOR woken IN
    SELECT DISTINCT new_rows.id FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.mode <> old_rows.mode
  LOOP
    PERFORM pg_notify('envoyos_work', 'events:' || woken);
  END LOOP;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_subscribers AFTER UPDATE ON events.subscribers
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION events.subscriber_changed();
--> statement-breakpoint
-- Automations skip executions of paused rules, so an unpaused rule's due executions need a pass.
CREATE FUNCTION events.rule_resumed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id WHERE old_rows.paused AND NOT new_rows.paused
  ) THEN
    PERFORM pg_notify('envoyos_work', 'automations');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_automations AFTER UPDATE ON events.rules
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION events.rule_resumed();
--> statement-breakpoint
-- An automation step waiting on a provided operation polls with a backoff of up to a minute. When the run it submitted
-- finishes, that step becomes due at once and the scheduler wakes. Due 0 means due at once: the scheduler's clock is
-- the application's, so the trigger never reads its own.
CREATE FUNCTION events.automation_job_finished() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  UPDATE events.automations SET due = 0
  FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
  WHERE new_rows.checkpoint->>'_tag' = 'AutomationProof'
    AND automations.id = (new_rows.checkpoint->>'automation')::uuid
    AND automations.step = (new_rows.checkpoint->>'step')::integer
    AND automations.state = 'waiting'
    AND new_rows.status IN ('completed', 'failed', 'cancelled', 'timed_out')
    AND old_rows.status NOT IN ('completed', 'failed', 'cancelled', 'timed_out');
  IF FOUND THEN
    PERFORM pg_notify('envoyos_work', 'automations');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_automations AFTER UPDATE ON workflows.runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION events.automation_job_finished();
--> statement-breakpoint
-- An agent run waiting for the owner to approve a provided-operation call becomes claimable when that run leaves
-- waiting_approval, so the decision wakes the agent scheduler as an integration approval does.
CREATE FUNCTION agents.call_decided() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    JOIN agents.runs waiting ON waiting.call = new_rows.id
    WHERE old_rows.status = 'waiting_approval' AND new_rows.status <> 'waiting_approval'
  ) THEN
    PERFORM pg_notify('envoyos_work', 'agents');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_agents AFTER UPDATE ON workflows.runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION agents.call_decided();
--> statement-breakpoint
-- Wakes TG_ARGV[0] when the statement inserted at least one row.
CREATE FUNCTION events.wake_inserted() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM inserted) THEN
    PERFORM pg_notify('envoyos_work', TG_ARGV[0]);
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_toolflows_inserted AFTER INSERT ON workflows.tool_runs
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION events.wake_inserted('toolflows');
--> statement-breakpoint
-- The runner rewrites a waiting run on every pass. Only a real change of status or step wakes it, or it would spin.
CREATE FUNCTION workflows.tool_run_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.status <> old_rows.status OR new_rows.step <> old_rows.step
  ) THEN
    PERFORM pg_notify('envoyos_work', 'toolflows');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_toolflows_changed AFTER UPDATE ON workflows.tool_runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION workflows.tool_run_changed();
--> statement-breakpoint
CREATE FUNCTION workflows.tool_flow_events() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM inserted JOIN workflows.tool_flows f
      ON f.enabled AND f.trigger->>'kind' = 'event' AND f.trigger->>'app' = inserted.app
      AND f.trigger->>'event' = inserted.name
  ) THEN
    PERFORM pg_notify('envoyos_work', 'toolflows');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_toolflows AFTER INSERT ON events.outbox
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION workflows.tool_flow_events();
--> statement-breakpoint
-- Agent runs waiting for approval and tool flow steps wait on an execution to settle.
CREATE FUNCTION integrations.execution_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id WHERE new_rows.state <> old_rows.state) THEN
    PERFORM pg_notify('envoyos_work', 'agents');
    PERFORM pg_notify('envoyos_work', 'toolflows');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_waiters AFTER UPDATE ON integrations.executions
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION integrations.execution_changed();
--> statement-breakpoint
-- A resumed, unblocked or refreshed sync becomes ready sooner than the task planned. The task's own moves out of
-- running are excluded, because it computes its next due time after the pass.
CREATE FUNCTION integrations.sync_ready() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.state = 'ready'
      AND (old_rows.state NOT IN ('ready', 'running') OR (old_rows.state = 'ready' AND new_rows.due < old_rows.due))
  ) THEN
    PERFORM pg_notify('envoyos_work', 'sync');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_sync AFTER UPDATE ON integrations.syncs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION integrations.sync_ready();
--> statement-breakpoint
CREATE FUNCTION integrations.wake_refresh_waiters() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'connection:' || NEW.id::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_refresh_waiters AFTER UPDATE OF refresh_until ON integrations.connections
FOR EACH ROW WHEN (OLD.refresh_until IS NOT NULL AND NEW.refresh_until IS NULL)
EXECUTE FUNCTION integrations.wake_refresh_waiters();
--> statement-breakpoint
-- Notifications scrub the link and code of a revoked invitation. Their next due time covers only expiry.
CREATE FUNCTION core.invitation_revoked() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id WHERE new_rows.revoked AND NOT old_rows.revoked
  ) THEN
    PERFORM pg_notify('envoyos_work', 'notifications');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_notifications AFTER UPDATE ON core.invitations
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION core.invitation_revoked();
--> statement-breakpoint
CREATE FUNCTION storage.move_requested() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.state = 'moving' AND (old_rows.state <> 'moving' OR new_rows.revision <> old_rows.revision)
  ) THEN
    PERFORM pg_notify('envoyos_work', 'storage.move');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_move AFTER UPDATE ON storage.placement
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION storage.move_requested();
--> statement-breakpoint
-- A document needs publishing when its delivery mark is cleared or it is withdrawn. The publisher's own marks never
-- match, so it does not wake itself.
CREATE FUNCTION search.publish_inserted() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM inserted WHERE delivered_to IS NULL) THEN
    PERFORM pg_notify('envoyos_work', 'search.publish');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_publish_inserted AFTER INSERT ON search.documents
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION search.publish_inserted();
--> statement-breakpoint
CREATE FUNCTION search.publish_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows USING (app, kind, id)
    WHERE (new_rows.delivered_to IS NULL AND old_rows.delivered_to IS NOT NULL)
      OR (new_rows.withdrawn AND NOT old_rows.withdrawn)
  ) THEN
    PERFORM pg_notify('envoyos_work', 'search.publish');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_publish_changed AFTER UPDATE ON search.documents
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search.publish_changed();
--> statement-breakpoint

-- Access changes reach installed apps and live streams on the same `envoyos_work` channel, so Core opens no other
-- LISTEN connection. PostgreSQL folds identical notifications inside one transaction, so a bulk change sends one
-- message per installation.
CREATE FUNCTION core.notify_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || COALESCE(NEW.id, OLD.id)::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER UPDATE OF revision, status, grants, release, healthy, restoring, credential OR DELETE
ON core.installations FOR EACH ROW EXECUTE FUNCTION core.notify_access();
--> statement-breakpoint
CREATE FUNCTION core.notify_grant_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || COALESCE(NEW.installation, OLD.installation)::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER INSERT OR UPDATE OR DELETE ON core.workspace_grants
FOR EACH ROW EXECUTE FUNCTION core.notify_grant_access();
--> statement-breakpoint
-- Installed-app sessions use the key 'installed:<installation>:<revision>'. Other keys name Core surfaces. The trigger
-- also fires when a session family's delete cascades here.
CREATE FUNCTION core.notify_app_session_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || split_part(OLD.app, ':', 2));
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER DELETE ON core.app_sessions
FOR EACH ROW WHEN (OLD.app LIKE 'installed:%') EXECUTE FUNCTION core.notify_app_session_access();
--> statement-breakpoint
CREATE FUNCTION core.notify_guest_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || installation::text)
  FROM core.workspace_grants WHERE guest = NEW.id;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER UPDATE OF disabled ON core.guests
FOR EACH ROW WHEN (OLD.disabled IS DISTINCT FROM NEW.disabled) EXECUTE FUNCTION core.notify_guest_access();
--> statement-breakpoint
-- Live streams check every session again on this hint, so the payload names no session.
CREATE FUNCTION core.notify_session() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'session');
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_session AFTER DELETE ON core.session_families
FOR EACH ROW EXECUTE FUNCTION core.notify_session();
--> statement-breakpoint
-- An installation's watch learns when one of its devices' tokens stops working, through revocation, rotation or
-- account recovery. The payload is 'device:<installation>:<device>'.
CREATE FUNCTION core.notify_device_revoked() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'device:' || OLD.installation::text || ':' || OLD.id::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_device_revoked AFTER UPDATE OF token_digest, revoked ON core.devices
FOR EACH ROW WHEN (
  OLD.installation IS NOT NULL AND OLD.token_digest IS NOT NULL AND
  (NEW.token_digest IS DISTINCT FROM OLD.token_digest OR (NEW.revoked AND NOT OLD.revoked))
) EXECUTE FUNCTION core.notify_device_revoked();
--> statement-breakpoint

-- Storage quota counters. Counted bytes are objects with deleted_at IS NULL and native objects whose write finished
-- (state live or deleting). An object or native row never changes its app or owner.
CREATE FUNCTION storage.add_usage(scope_app text, scope_owner uuid, delta bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO storage.quotas AS q (app, owner, stored_bytes) VALUES (scope_app, scope_owner, delta)
  ON CONFLICT (app, owner) DO UPDATE SET stored_bytes = q.stored_bytes + excluded.stored_bytes
$$;
--> statement-breakpoint
CREATE FUNCTION storage.track_object_usage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  delta bigint := 0;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF OLD.deleted_at IS NULL THEN delta := delta - OLD.bytes; END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.deleted_at IS NULL THEN delta := delta + NEW.bytes; END IF;
  END IF;
  IF delta <> 0 THEN
    IF TG_OP = 'DELETE' THEN
      PERFORM storage.add_usage(OLD.app, OLD.owner, delta);
    ELSE
      PERFORM storage.add_usage(NEW.app, NEW.owner, delta);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER track_usage AFTER INSERT OR DELETE OR UPDATE OF deleted_at, bytes ON storage.objects
FOR EACH ROW EXECUTE FUNCTION storage.track_object_usage();
--> statement-breakpoint
CREATE FUNCTION storage.track_native_usage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  delta bigint := 0;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF OLD.state <> 'pending' THEN delta := delta - OLD.bytes; END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.state <> 'pending' THEN delta := delta + NEW.bytes; END IF;
  END IF;
  IF delta <> 0 THEN
    IF TG_OP = 'DELETE' THEN
      PERFORM storage.add_usage(OLD.app, OLD.owner, delta);
    ELSE
      PERFORM storage.add_usage(NEW.app, NEW.owner, delta);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER track_usage AFTER INSERT OR DELETE OR UPDATE OF bytes, state ON storage.native_objects
FOR EACH ROW EXECUTE FUNCTION storage.track_native_usage();
--> statement-breakpoint

-- Nothing publishes about a deleted record, so its revision counter in events.revisions goes with it, including files
-- removed by the source_id cascade. The file trigger's name sorts after object_events, so it runs after the delete
-- event. Approvals are read before a run's delete cascades to them, so the workflow trigger runs per row before it.
CREATE FUNCTION storage.purge_revisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM events.revisions WHERE app = OLD.app AND resource = 'file' AND resource_id = OLD.id::text;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER revisions_purge AFTER DELETE ON storage.objects
FOR EACH ROW EXECUTE FUNCTION storage.purge_revisions();
--> statement-breakpoint
CREATE FUNCTION workflows.purge_revisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM events.revisions WHERE app = OLD.app AND (
    (resource IN ('run', 'report') AND resource_id = OLD.id::text)
    OR (resource = 'approval' AND resource_id IN (SELECT id::text FROM workflows.approvals WHERE run = OLD.id))
  );
  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER revisions_purge BEFORE DELETE ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION workflows.purge_revisions();
--> statement-breakpoint
CREATE FUNCTION agents.purge_revisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM events.revisions r USING gone WHERE r.app = gone.app AND r.resource = 'agent'
    AND r.resource_id = gone.id::text;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER revisions_purge AFTER DELETE ON agents.runs
REFERENCING OLD TABLE AS gone FOR EACH STATEMENT EXECUTE FUNCTION agents.purge_revisions();
--> statement-breakpoint

-- The runtime cannot delete audit rows. These functions, owned by the migrator, prune them. core.prune_audit refuses
-- any cut inside 365 days. Every refused anonymous request writes a deny row, so those grow with hostile traffic:
-- core.prune_anonymous_denies prunes only them and never cuts inside 30 days by the database's clock.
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
CREATE FUNCTION core.prune_anonymous_denies(p_before bigint, p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  floor_before bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint - 30::bigint * 86400000;
  removed integer := 0;
BEGIN
  IF p_limit NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'invalid batch size' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  DELETE FROM core.identity_audit WHERE id IN
    (SELECT id FROM core.identity_audit
     WHERE actor = 'anonymous' AND decision = 'deny' AND at < least(p_before, floor_before)
     ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END
$$;
--> statement-breakpoint

-- Drizzle does not manage grants. The runtime gets only what its queries need, and apps/server/test/fixtures/Grants.ts
-- lists the same privileges for Records.test.ts. Audit tables are append-only. A cascade runs as the table owner, so a
-- child only a cascade deletes needs no DELETE. Purging an app deletes the rows it left, and retention locks rows
-- before pruning them, which needs UPDATE on one column: events are append-only facts, so the outbox grants UPDATE on
-- its id alone.
GRANT USAGE ON SCHEMA agents, ai, core, events, integrations, knowledge, library, mcp, notifications, recovery, search, storage, webhooks, workflows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON agents.controls TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON agents.definitions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON agents.pending_events TO runtime;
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
GRANT SELECT, INSERT, UPDATE, DELETE ON ai.usage_days TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.app_links TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.app_sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.authorization_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.blocked_capabilities TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.credentials TO runtime;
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
GRANT SELECT, INSERT, UPDATE, DELETE ON core.intents TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.invitations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.owner TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.passkey_challenges TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.passkeys TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.recovery_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.retention_runs TO runtime;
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
GRANT SELECT, INSERT, UPDATE, DELETE ON core.shares TO runtime;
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
GRANT SELECT, INSERT, DELETE, UPDATE (id) ON events.outbox TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON events.publications TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON events.revisions TO runtime;
--> statement-breakpoint
GRANT SELECT ON events.routes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON events.rules TO runtime;
--> statement-breakpoint
GRANT SELECT, UPDATE ON events.subscribers TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON integrations.api_clients TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON integrations.authorizations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.bindings TO runtime;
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
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.syncs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.targets TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.tool_packages TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON knowledge.evaluations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge.indexes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON library.instructions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON library.memories TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.clients TO runtime;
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
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.inbox TO runtime;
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
GRANT SELECT ON recovery.isolation TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON search.delivery_lease TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.documents TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.embedding_queue TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.embeddings TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.generations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON search.links TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.models TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON search.rebuilds TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.blobs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.collections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.handoffs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.moves TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.native_objects TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO runtime;
--> statement-breakpoint
GRANT SELECT, UPDATE ON storage.placement TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.processing_jobs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.quotas TO runtime;
--> statement-breakpoint
GRANT SELECT ON storage.recovery_pins TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.uploads TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (elapsed, outcome, reason, status) ON webhooks.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.endpoints TO runtime;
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
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.schedules TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.steps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_flows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.worker_policies TO runtime;
--> statement-breakpoint
-- Trigger functions run as the invoker and keep PostgreSQL's default EXECUTE for PUBLIC. The pruning functions are
-- SECURITY DEFINER, so only the runtime may call them.
REVOKE ALL ON FUNCTION core.prune_audit(bigint, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION core.prune_audit(bigint, integer) TO runtime;
--> statement-breakpoint
REVOKE ALL ON FUNCTION core.prune_anonymous_denies(bigint, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION core.prune_anonymous_denies(bigint, integer) TO runtime;
