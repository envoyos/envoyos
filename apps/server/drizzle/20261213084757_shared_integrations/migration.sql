ALTER TABLE "mcp"."clients" ADD COLUMN "scopes" jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" ADD COLUMN "discovery" text NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."grants" ADD COLUMN "app" text NOT NULL;--> statement-breakpoint
ALTER TABLE "mcp"."clients" DROP COLUMN "app";--> statement-breakpoint
ALTER TABLE "mcp"."clients" DROP COLUMN "prompts";--> statement-breakpoint
ALTER TABLE "mcp"."clients" DROP COLUMN "resources";--> statement-breakpoint
ALTER TABLE "mcp"."clients" DROP COLUMN "native";