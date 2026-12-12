CREATE SCHEMA "integrations";
--> statement-breakpoint
CREATE SCHEMA "webhooks";
--> statement-breakpoint
CREATE SCHEMA "notifications";
--> statement-breakpoint
CREATE TABLE "integrations"."authorizations" (
	"state" text PRIMARY KEY,
	"owner" uuid NOT NULL,
	"session" text NOT NULL,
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
	"connection_revision" integer NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations"."connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"provider" text NOT NULL,
	"origin" text NOT NULL,
	"subject" text NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"credential" uuid NOT NULL,
	"scopes" text[] NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"expires" bigint,
	"last_used" bigint,
	"checked" bigint,
	"health" text DEFAULT 'healthy' NOT NULL,
	"revocation" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"cooldown" bigint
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
	"approvedBy" uuid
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
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "integrations"."targets" (
	"connection" uuid,
	"revision" integer NOT NULL,
	"kind" text,
	"target" text,
	"label" text NOT NULL,
	CONSTRAINT "targets_pkey" PRIMARY KEY("connection","kind","target")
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
	CONSTRAINT "attempts_pkey" PRIMARY KEY("delivery","generation")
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
	"due" bigint NOT NULL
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
	"last_rejected" bigint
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
	"received" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."challenges" (
	"invitation" uuid PRIMARY KEY,
	"destination" uuid NOT NULL,
	"link" text UNIQUE,
	"code" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires" bigint NOT NULL,
	"sent" bigint,
	"verified" boolean DEFAULT false NOT NULL,
	"delivery" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"destination" uuid NOT NULL,
	"fingerprint" text NOT NULL,
	"origin" text,
	"device" text,
	"verified" bigint,
	"disabled" bigint,
	"created" bigint NOT NULL,
	"code" text,
	"expires" bigint,
	"attempts" integer DEFAULT 0 NOT NULL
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
	"batch" uuid,
	"updated" bigint NOT NULL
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
	"total" integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "binding_slot" ON "integrations"."bindings" ("owner","app","environment","slot");--> statement-breakpoint
CREATE INDEX "account_subject" ON "integrations"."connections" ("owner","provider","origin","subject");--> statement-breakpoint
CREATE UNIQUE INDEX "execution_key" ON "integrations"."executions" ("owner","app","key");--> statement-breakpoint
CREATE INDEX "execution_budget" ON "integrations"."executions" ("connection","updated");--> statement-breakpoint
CREATE INDEX "execution_history" ON "integrations"."executions" ("owner","started");--> statement-breakpoint
CREATE INDEX "sync_due" ON "integrations"."syncs" ("state","due");--> statement-breakpoint
CREATE UNIQUE INDEX "sync_binding" ON "integrations"."syncs" ("binding","revision","operation");--> statement-breakpoint
CREATE UNIQUE INDEX "hook_delivery" ON "webhooks"."deliveries" ("endpoint","event");--> statement-breakpoint
CREATE INDEX "hook_due" ON "webhooks"."deliveries" ("state","due");--> statement-breakpoint
CREATE INDEX "hook_history" ON "webhooks"."deliveries" ("endpoint","created");--> statement-breakpoint
CREATE INDEX "hook_owner" ON "webhooks"."endpoints" ("owner");--> statement-breakpoint
CREATE INDEX "hook_source" ON "webhooks"."endpoints" ("connection");--> statement-breakpoint
CREATE INDEX "hook_app" ON "webhooks"."endpoints" ("app","enabled");--> statement-breakpoint
CREATE UNIQUE INDEX "hook_receipt" ON "webhooks"."receipts" ("provider","connection","delivery");--> statement-breakpoint
CREATE INDEX "hook_received" ON "webhooks"."receipts" ("endpoint","received");--> statement-breakpoint
CREATE INDEX "channel_owner" ON "notifications"."channels" ("owner","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "channel_address" ON "notifications"."channels" ("owner","fingerprint");--> statement-breakpoint
CREATE UNIQUE INDEX "delivery_destination" ON "notifications"."deliveries" ("occurrence","channel");--> statement-breakpoint
CREATE INDEX "notification_due" ON "notifications"."deliveries" ("state","due");--> statement-breakpoint
CREATE UNIQUE INDEX "inbox_group" ON "notifications"."inbox" ("owner","app","category","group_key");--> statement-breakpoint
CREATE INDEX "inbox_page" ON "notifications"."inbox" ("owner","updated","id");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_once" ON "notifications"."occurrences" ("owner","app","dedupe");--> statement-breakpoint
CREATE INDEX "inbox_history" ON "notifications"."occurrences" ("item","at");--> statement-breakpoint
ALTER TABLE "integrations"."authorizations" ADD CONSTRAINT "authorizations_reconnect_connections_id_fkey" FOREIGN KEY ("reconnect") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."bindings" ADD CONSTRAINT "bindings_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD CONSTRAINT "connections_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."executions" ADD CONSTRAINT "executions_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "integrations"."grants" ADD CONSTRAINT "grants_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."syncs" ADD CONSTRAINT "syncs_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id");--> statement-breakpoint
ALTER TABLE "integrations"."targets" ADD CONSTRAINT "targets_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."attempts" ADD CONSTRAINT "attempts_delivery_deliveries_id_fkey" FOREIGN KEY ("delivery") REFERENCES "webhooks"."deliveries"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."deliveries" ADD CONSTRAINT "deliveries_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."endpoints" ADD CONSTRAINT "endpoints_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_endpoint_endpoints_id_fkey" FOREIGN KEY ("endpoint") REFERENCES "webhooks"."endpoints"("id");--> statement-breakpoint
ALTER TABLE "webhooks"."receipts" ADD CONSTRAINT "receipts_connection_connections_id_fkey" FOREIGN KEY ("connection") REFERENCES "integrations"."connections"("id");--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_occurrence_occurrences_id_fkey" FOREIGN KEY ("occurrence") REFERENCES "notifications"."occurrences"("id");--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD CONSTRAINT "deliveries_channel_channels_id_fkey" FOREIGN KEY ("channel") REFERENCES "notifications"."channels"("id");--> statement-breakpoint
ALTER TABLE "notifications"."occurrences" ADD CONSTRAINT "occurrences_item_inbox_id_fkey" FOREIGN KEY ("item") REFERENCES "notifications"."inbox"("id");
--> statement-breakpoint
GRANT USAGE ON SCHEMA integrations,webhooks,notifications TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA integrations,webhooks,notifications TO envoyos_runtime;
--> statement-breakpoint
INSERT INTO events.subscribers (id,capacity,retries) VALUES ('webhooks',4,5),('inbox',4,5);
--> statement-breakpoint
CREATE FUNCTION events.integration_subscribers() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.name IN ('workflow.run.failed','workflow.approval.requested','integration.failed','integration.approval') THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'inbox',NEW.occurred);
  END IF;
  IF EXISTS (SELECT 1 FROM webhooks.endpoints WHERE enabled AND destination IS NOT NULL
    AND app=NEW.app AND NEW.name=ANY(events) AND since<=NEW.occurred) THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'webhooks',NEW.occurred);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER integration_subscriptions AFTER INSERT ON events.outbox FOR EACH ROW EXECUTE FUNCTION events.integration_subscribers();
