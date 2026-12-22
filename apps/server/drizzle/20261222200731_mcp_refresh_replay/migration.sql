ALTER TABLE "mcp"."refresh_tokens" ADD COLUMN "replay" text;--> statement-breakpoint
ALTER TABLE "mcp"."refresh_tokens" ADD COLUMN "replay_expires" bigint;