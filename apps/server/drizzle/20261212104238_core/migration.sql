CREATE SCHEMA "core";
--> statement-breakpoint
CREATE TABLE "core"."idempotency" (
	"principal" text,
	"application" text,
	"operation" text,
	"key_digest" text,
	"request_digest" text NOT NULL,
	"result_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_pkey" PRIMARY KEY("principal","application","operation","key_digest")
);
--> statement-breakpoint
GRANT USAGE ON SCHEMA core TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.idempotency TO envoyos_runtime;
