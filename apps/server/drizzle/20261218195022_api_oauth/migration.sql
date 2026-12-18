CREATE TABLE "integrations"."api_clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"callback" text NOT NULL,
	"credential" uuid NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "integrations"."authorizations" ADD COLUMN "imported" jsonb;--> statement-breakpoint
ALTER TABLE "integrations"."connections" ADD COLUMN "oauth_client" uuid;--> statement-breakpoint
CREATE INDEX "api_client_owner" ON "integrations"."api_clients" ("owner","callback");--> statement-breakpoint
ALTER TABLE "integrations"."api_clients" ADD CONSTRAINT "api_clients_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id");
--> statement-breakpoint
GRANT SELECT, INSERT ON integrations.api_clients TO runtime;
