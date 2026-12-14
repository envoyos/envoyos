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
	"grants" jsonb NOT NULL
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
	"revision" integer NOT NULL,
	"status" text NOT NULL,
	"grants" jsonb NOT NULL,
	"healthy" boolean DEFAULT false NOT NULL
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
	"token" text NOT NULL,
	"credential" text
);
--> statement-breakpoint
CREATE INDEX "installation_history_lookup" ON "core"."installation_history" ("installation","at");--> statement-breakpoint
ALTER TABLE "core"."installation_operations" ADD CONSTRAINT "installation_operations_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.installations, core.installation_operations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.installation_history TO runtime;
