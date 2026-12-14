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
	"history" jsonb DEFAULT '[]' NOT NULL,
	"values" jsonb DEFAULT '{}' NOT NULL,
	"cost" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."publications" (
	"app" uuid,
	"key" uuid,
	"digest" text NOT NULL,
	"event" uuid NOT NULL,
	"fields" jsonb NOT NULL,
	CONSTRAINT "publications_pkey" PRIMARY KEY("app","key")
);
--> statement-breakpoint
CREATE TABLE "events"."rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"source" uuid NOT NULL,
	"topic" text NOT NULL,
	"version" integer NOT NULL,
	"revision" integer NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"definition" jsonb NOT NULL,
	"pins" jsonb NOT NULL,
	"created" bigint NOT NULL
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
CREATE TABLE "notifications"."telegram_updates" (
	"id" text PRIMARY KEY,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflows"."worker_policies" (
	"app" uuid PRIMARY KEY,
	"state" text NOT NULL,
	"concurrency" integer NOT NULL,
	"capacity" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	"revision" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "notifications"."deliveries" ADD COLUMN "sent_at" bigint;--> statement-breakpoint
ALTER TABLE "workflows"."schedules" ADD COLUMN "installation_revision" integer;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD COLUMN "installation_revision" integer;--> statement-breakpoint
CREATE UNIQUE INDEX "automation_once" ON "events"."automations" ("rule","event");--> statement-breakpoint
CREATE INDEX "automation_due" ON "events"."automations" ("state","due");--> statement-breakpoint
CREATE INDEX "publication_event" ON "events"."publications" ("event");--> statement-breakpoint
CREATE INDEX "rule_trigger" ON "events"."rules" ("source","topic","version");--> statement-breakpoint
CREATE INDEX "telegram_interaction_expiry" ON "notifications"."telegram_interactions" ("expires");--> statement-breakpoint
CREATE INDEX "telegram_update_expiry" ON "notifications"."telegram_updates" ("at");--> statement-breakpoint
ALTER TABLE "events"."automations" ADD CONSTRAINT "automations_rule_rules_id_fkey" FOREIGN KEY ("rule") REFERENCES "events"."rules"("id");--> statement-breakpoint
ALTER TABLE "notifications"."telegram_interactions" ADD CONSTRAINT "telegram_interactions_link_telegram_links_id_fkey" FOREIGN KEY ("link") REFERENCES "notifications"."telegram_links"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.worker_policies, events.rules, events.automations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_interactions, notifications.telegram_updates TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON events.publications TO runtime;
--> statement-breakpoint
CREATE FUNCTION events.plan_automations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.name = 'storage.object.created' AND EXISTS (
    SELECT 1 FROM storage.objects WHERE id::text = NEW.resource_id AND app = NEW.app AND source_id IS NOT NULL
  ) THEN RETURN NULL; END IF;

  INSERT INTO events.automations (rule,event,revision,created,due)
    SELECT id, NEW.id, revision, NEW.occurred, NEW.occurred FROM events.rules
    WHERE source::text = NEW.app AND topic = NEW.name AND version = NEW.version AND NOT paused
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER plan_automations AFTER INSERT ON events.outbox
FOR EACH ROW EXECUTE FUNCTION events.plan_automations();
