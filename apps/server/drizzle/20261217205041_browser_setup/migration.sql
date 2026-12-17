ALTER TABLE "core"."owner" ADD COLUMN "setup_mode" text DEFAULT 'protected' NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."owner" ADD COLUMN "workspace_name" text;