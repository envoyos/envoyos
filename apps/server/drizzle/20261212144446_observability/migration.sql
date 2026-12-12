CREATE SCHEMA "telemetry";
--> statement-breakpoint
CREATE TABLE "telemetry"."incidents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"environment" text NOT NULL,
	"fingerprint" text NOT NULL,
	"rule" text NOT NULL,
	"app" text,
	"severity" text NOT NULL,
	"started" bigint NOT NULL,
	"detected" bigint NOT NULL,
	"acknowledged" bigint,
	"resolved" bigint,
	"silenced_until" bigint
);
--> statement-breakpoint
CREATE TABLE "telemetry"."notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"incident" uuid NOT NULL,
	"at" bigint NOT NULL,
	"body" text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "incident_occurrence" ON "telemetry"."incidents" ("environment","fingerprint","started");--> statement-breakpoint
CREATE INDEX "incident_recent" ON "telemetry"."incidents" ("environment","started","id");--> statement-breakpoint
CREATE INDEX "incident_notes" ON "telemetry"."notes" ("incident","at");--> statement-breakpoint
ALTER TABLE "telemetry"."notes" ADD CONSTRAINT "notes_incident_incidents_id_fkey" FOREIGN KEY ("incident") REFERENCES "telemetry"."incidents"("id") ON DELETE CASCADE;--> statement-breakpoint
GRANT USAGE ON SCHEMA telemetry TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA telemetry TO envoyos_runtime;
