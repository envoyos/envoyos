CREATE TABLE "mcp"."refresh_tokens" (
	"digest" text PRIMARY KEY,
	"client" uuid NOT NULL,
	"spent" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."requests" (
	"digest" text PRIMARY KEY,
	"audience" text NOT NULL,
	"clientId" text NOT NULL,
	"name" text NOT NULL,
	"redirect" text NOT NULL,
	"state" text,
	"challenge" text NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "clientId" text NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "redirect" text NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "ongoing" boolean NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "challenge" text NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "accessExpires" bigint;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "lastUsed" bigint;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ALTER COLUMN "digest" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD CONSTRAINT "clients_code_key" UNIQUE("code");--> statement-breakpoint
CREATE INDEX "mcp_refresh_client" ON "mcp"."refresh_tokens" ("client");--> statement-breakpoint
CREATE INDEX "mcp_request_expiry" ON "mcp"."requests" ("expires");--> statement-breakpoint
ALTER TABLE "mcp"."refresh_tokens" ADD CONSTRAINT "refresh_tokens_client_clients_id_fkey" FOREIGN KEY ("client") REFERENCES "mcp"."clients"("id");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.requests, mcp.refresh_tokens TO runtime;
