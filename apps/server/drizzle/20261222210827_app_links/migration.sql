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
	CONSTRAINT "app_links_kind" CHECK ("kind" IN ('operation', 'events', 'search', 'references')),
	CONSTRAINT "app_links_mode" CHECK ("mode" IN ('allow', 'ask')),
	CONSTRAINT "app_links_state" CHECK ("state" IN ('pending', 'granted', 'revoked'))
);
--> statement-breakpoint
ALTER TABLE "core"."installation_operations" ADD COLUMN "links" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."installation_operations" ADD COLUMN "confirmations" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
CREATE INDEX "app_links_granted" ON "core"."app_links" ("provider","kind","name","version") WHERE "state" = 'granted';--> statement-breakpoint
ALTER TABLE "core"."app_links" ADD CONSTRAINT "app_links_caller_installations_id_fkey" FOREIGN KEY ("caller") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.app_links TO runtime;
