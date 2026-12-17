CREATE TABLE "core"."workspace_grants" (
	"id" uuid PRIMARY KEY,
	"issuer" text NOT NULL,
	"guest" text NOT NULL,
	"installation" uuid NOT NULL,
	"workspace" text NOT NULL,
	"actions" text[] NOT NULL,
	"tester" boolean NOT NULL,
	"expires" bigint NOT NULL,
	"revision" integer NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD COLUMN "workspace" text DEFAULT 'demo' NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD COLUMN "actions" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."app_sessions" ADD COLUMN "workspace_grant" uuid;--> statement-breakpoint
CREATE INDEX "workspace_recipient" ON "core"."workspace_grants" ("guest","installation","expires");--> statement-breakpoint
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_id_invitations_id_fkey" FOREIGN KEY ("id") REFERENCES "core"."invitations"("id");--> statement-breakpoint
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_guest_guests_id_fkey" FOREIGN KEY ("guest") REFERENCES "core"."guests"("id");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.workspace_grants TO runtime;
