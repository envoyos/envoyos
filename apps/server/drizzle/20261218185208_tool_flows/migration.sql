CREATE TABLE "workflows"."tool_flows" (
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"name" text NOT NULL,
	"credential" uuid NOT NULL,
	"steps" jsonb NOT NULL,
	"trigger" jsonb NOT NULL,
	"onFailure" text NOT NULL,
	"enabled" boolean NOT NULL,
	"since" bigint NOT NULL,
	"nextAt" bigint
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
	CONSTRAINT "tool_runs_flow_key_unique" UNIQUE("flow","key")
);
--> statement-breakpoint
CREATE INDEX "tool_runs_ready" ON "workflows"."tool_runs" ("status","updated");--> statement-breakpoint
ALTER TABLE "workflows"."tool_runs" ADD CONSTRAINT "tool_runs_flow_tool_flows_id_fkey" FOREIGN KEY ("flow") REFERENCES "workflows"."tool_flows"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_flows, workflows.tool_runs TO runtime;
