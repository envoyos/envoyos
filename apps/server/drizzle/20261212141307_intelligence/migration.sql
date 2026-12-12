CREATE SCHEMA "knowledge";
--> statement-breakpoint
CREATE SCHEMA "ai";
--> statement-breakpoint
CREATE SCHEMA "library";
--> statement-breakpoint
CREATE SCHEMA "agents";
--> statement-breakpoint
CREATE SCHEMA "mcp";
--> statement-breakpoint
CREATE TABLE "knowledge"."evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"app" text NOT NULL,
	"created" bigint NOT NULL,
	"report" jsonb NOT NULL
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
	"config" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai"."limits" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"key" text NOT NULL,
	"config" jsonb NOT NULL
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
	"created" bigint NOT NULL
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
	"finished" bigint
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
	"definition" jsonb NOT NULL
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
	"metadata" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents"."controls" (
	"owner" uuid PRIMARY KEY,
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
	"eventAfter" bigint,
	"lastEvent" uuid,
	CONSTRAINT "definitions_pkey" PRIMARY KEY("id","revision")
);
--> statement-breakpoint
CREATE TABLE "agents"."runs" (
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
	"reason" text,
	"due" bigint NOT NULL,
	"created" bigint NOT NULL,
	"updated" bigint NOT NULL,
	"deadline" bigint NOT NULL,
	"expires" bigint NOT NULL,
	CONSTRAINT "runs_owner_environment_app_key_unique" UNIQUE("owner","environment","app","key")
);
--> statement-breakpoint
CREATE TABLE "agents"."steps" (
	"run" uuid,
	"generation" integer,
	"kind" text NOT NULL,
	"operation" text,
	"reference" uuid,
	"created" bigint NOT NULL,
	CONSTRAINT "steps_pkey" PRIMARY KEY("run","generation")
);
--> statement-breakpoint
CREATE TABLE "mcp"."clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"name" text NOT NULL,
	"app" text NOT NULL,
	"audience" text NOT NULL,
	"digest" text NOT NULL UNIQUE,
	"prompts" boolean NOT NULL,
	"resources" boolean NOT NULL,
	"created" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	"window" bigint NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."grants" (
	"client" uuid,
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
CREATE TABLE "mcp"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"client" uuid NOT NULL,
	"started" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"closed" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_model" ON "knowledge"."indexes" ("owner","environment","app","model");--> statement-breakpoint
CREATE UNIQUE INDEX "budget_scope" ON "ai"."limits" ("owner","environment","key");--> statement-breakpoint
CREATE UNIQUE INDEX "model_revision" ON "ai"."profiles" ("owner","environment","name","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "invocation_attempt" ON "ai"."requests" ("owner","environment","app","key","attempt");--> statement-breakpoint
CREATE INDEX "usage_period" ON "ai"."requests" ("owner","environment","started");--> statement-breakpoint
CREATE UNIQUE INDEX "instruction_revision" ON "library"."instructions" ("owner","environment","kind","name","revision");--> statement-breakpoint
CREATE INDEX "memory_scope" ON "library"."memories" ("owner","environment","app");--> statement-breakpoint
CREATE INDEX "agent_owner" ON "agents"."definitions" ("owner","app","active");--> statement-breakpoint
CREATE INDEX "agent_wake" ON "agents"."definitions" ("next");--> statement-breakpoint
CREATE INDEX "agent_queue" ON "agents"."runs" ("status","due");--> statement-breakpoint
CREATE INDEX "agent_children" ON "agents"."runs" ("parent");--> statement-breakpoint
CREATE INDEX "agent_history" ON "agents"."runs" ("owner","created");--> statement-breakpoint
CREATE INDEX "agent_retention" ON "agents"."runs" ("expires");--> statement-breakpoint
CREATE INDEX "mcp_owner" ON "mcp"."clients" ("owner");--> statement-breakpoint
CREATE INDEX "mcp_activity_client" ON "mcp"."invocations" ("client","started");--> statement-breakpoint
CREATE INDEX "mcp_session_client" ON "mcp"."sessions" ("client");--> statement-breakpoint
ALTER TABLE "agents"."steps" ADD CONSTRAINT "steps_run_runs_id_fkey" FOREIGN KEY ("run") REFERENCES "agents"."runs"("id");--> statement-breakpoint
ALTER TABLE "mcp"."grants" ADD CONSTRAINT "grants_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");--> statement-breakpoint
ALTER TABLE "mcp"."invocations" ADD CONSTRAINT "invocations_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");--> statement-breakpoint
ALTER TABLE "mcp"."sessions" ADD CONSTRAINT "sessions_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");--> statement-breakpoint
GRANT USAGE ON SCHEMA ai,knowledge,library,agents,mcp TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA ai,knowledge,library,agents,mcp TO envoyos_runtime;
