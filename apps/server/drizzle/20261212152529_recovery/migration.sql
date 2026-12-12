CREATE SCHEMA "recovery";
--> statement-breakpoint
CREATE TABLE "recovery"."checks" (
	"kind" text PRIMARY KEY,
	"at" bigint NOT NULL,
	"healthy" boolean NOT NULL,
	"archived" bigint,
	"oldest" bigint,
	"pending" integer,
	"free" bigint,
	"failures" integer,
	"duration" bigint,
	"database_loss" bigint,
	"object_loss" bigint,
	"point" uuid
);
--> statement-breakpoint
CREATE TABLE "recovery"."isolation" (
	"id" text PRIMARY KEY,
	"point" uuid NOT NULL,
	"phase" text NOT NULL,
	"changed" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recovery"."points" (
	"id" uuid PRIMARY KEY,
	"started" bigint NOT NULL,
	"state" text NOT NULL,
	"target" bigint,
	"verified" bigint,
	"backup" text,
	"count" integer,
	"bytes" bigint,
	"digest" text
);
--> statement-breakpoint
CREATE TABLE "storage"."recovery_pins" (
	"id" uuid PRIMARY KEY,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX "recovery_latest" ON "recovery"."points" ("state","started");
--> statement-breakpoint
GRANT USAGE ON SCHEMA recovery TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT ON ALL TABLES IN SCHEMA recovery TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT ON storage.recovery_pins TO envoyos_runtime;
