CREATE TABLE "integrations"."call_windows" (
	"binding" uuid PRIMARY KEY,
	"day" integer NOT NULL,
	"calls" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "core"."credentials" ADD COLUMN "created_at" bigint;--> statement-breakpoint
ALTER TABLE "core"."credentials" ADD COLUMN "rotated_at" bigint;--> statement-breakpoint
ALTER TABLE "integrations"."bindings" ADD COLUMN "policy" jsonb DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD COLUMN "refresh_until" bigint;--> statement-breakpoint
ALTER TABLE "agents"."controls" ADD COLUMN "paused_apps" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "credential_activity" ON "core"."identity_audit" ("target","action","at");--> statement-breakpoint
ALTER TABLE "integrations"."call_windows" ADD CONSTRAINT "call_windows_binding_bindings_id_fkey" FOREIGN KEY ("binding") REFERENCES "integrations"."bindings"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.call_windows TO runtime;
