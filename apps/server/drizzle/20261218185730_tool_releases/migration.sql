CREATE TABLE "integrations"."tool_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL,
	"slug" text NOT NULL,
	"version" integer NOT NULL,
	"publisher" text NOT NULL,
	"digest" text NOT NULL,
	"format" text NOT NULL,
	"host" text NOT NULL,
	"tools" jsonb NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"deployed" boolean DEFAULT false NOT NULL,
	"created" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp"."programs" (
	"key" text PRIMARY KEY,
	"digest" text NOT NULL,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "tool_package_digest" ON "integrations"."tool_packages" ("owner","digest");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.tool_packages, mcp.programs TO runtime;
