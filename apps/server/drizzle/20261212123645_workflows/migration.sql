CREATE SCHEMA "workflows";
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
CREATE TABLE "workflows"."schedules" (
	"id" uuid PRIMARY KEY,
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
	"revision" integer DEFAULT 1 NOT NULL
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
	CONSTRAINT "approvals_run_generation_unique" UNIQUE("run","generation")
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
	CONSTRAINT "attempts_pkey" PRIMARY KEY("run","generation")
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
	CONSTRAINT "history_pkey" PRIMARY KEY("run","sequence")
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
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"job" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"principal" text NOT NULL,
	"environment" text DEFAULT 'private' NOT NULL,
	"grant" uuid,
	"binding" uuid,
	"bindingRevision" bigint,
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
	CONSTRAINT "runs_app_principal_job_key_unique" UNIQUE("app","principal","job","key")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "occurrence_instant" ON "workflows"."occurrences" ("schedule","scheduled_at");--> statement-breakpoint
CREATE INDEX "occurrence_history" ON "workflows"."occurrences" ("schedule","submitted_at");--> statement-breakpoint
CREATE INDEX "schedules_due" ON "workflows"."schedules" ("paused","deleted","next_at");--> statement-breakpoint
CREATE INDEX "runs_ready" ON "workflows"."runs" ("status","due");--> statement-breakpoint
CREATE INDEX "runs_scope" ON "workflows"."runs" ("app","created");--> statement-breakpoint
ALTER TABLE "workflows"."machines" ADD CONSTRAINT "machines_id_devices_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."devices"("id");--> statement-breakpoint
ALTER TABLE "workflows"."occurrences" ADD CONSTRAINT "occurrences_schedule_schedules_id_fkey" FOREIGN KEY ("schedule") REFERENCES "workflows"."schedules"("id");--> statement-breakpoint
ALTER TABLE "workflows"."approvals" ADD CONSTRAINT "approvals_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."attempts" ADD CONSTRAINT "attempts_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."history" ADD CONSTRAINT "history_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "workflows"."reports" ADD CONSTRAINT "reports_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "workflows"."runs"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT USAGE ON SCHEMA workflows TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA workflows TO envoyos_runtime;
