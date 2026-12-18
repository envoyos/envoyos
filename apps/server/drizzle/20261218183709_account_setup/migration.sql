CREATE TABLE "integrations"."setups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"app" uuid NOT NULL,
	"revision" integer NOT NULL,
	"slot" text NOT NULL,
	"expires" bigint NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "integrations"."bindings" ADD COLUMN "installation_revision" integer;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.setups TO runtime;
