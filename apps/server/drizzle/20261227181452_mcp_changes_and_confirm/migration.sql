ALTER TABLE "mcp"."clients" ADD COLUMN "system" jsonb DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "changes" text DEFAULT 'ask' NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD COLUMN "run" uuid;--> statement-breakpoint
CREATE INDEX "invocations_run" ON "mcp"."invocations" ("run");--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD CONSTRAINT "invocations_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD CONSTRAINT "clients_changes" CHECK ("changes" IN ('allow', 'ask'));--> statement-breakpoint
ALTER TABLE "core"."passkey_challenges" DROP CONSTRAINT "passkey_challenges_mode", ADD CONSTRAINT "passkey_challenges_mode" CHECK ("mode" IN ('recover', 'add', 'login', 'guest', 'confirm'));--> statement-breakpoint
-- A held call stores the run it waits for, so the client can collect its result.
GRANT UPDATE (run) ON mcp.invocations TO runtime;
