CREATE TABLE "core"."intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"source" uuid NOT NULL,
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
ALTER TABLE "storage"."handoffs" ADD COLUMN "intent" uuid;--> statement-breakpoint
CREATE INDEX "intent_expiry" ON "core"."intents" ("expires_at");--> statement-breakpoint
CREATE INDEX "intent_source" ON "core"."intents" ("source");--> statement-breakpoint
CREATE INDEX "intent_handler" ON "core"."intents" ("handler");--> statement-breakpoint
ALTER TABLE "core"."intents" ADD CONSTRAINT "intents_source_installations_id_fkey" FOREIGN KEY ("source") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."intents" ADD CONSTRAINT "intents_handler_installations_id_fkey" FOREIGN KEY ("handler") REFERENCES "core"."installations"("id") ON DELETE SET NULL;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.intents TO runtime;
