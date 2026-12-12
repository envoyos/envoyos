CREATE TABLE "events"."enabled_apps" (
	"id" text PRIMARY KEY
);

--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.enabled_apps TO envoyos_runtime;
