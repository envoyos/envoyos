ALTER TABLE "core"."share_uploads" ADD COLUMN "revision" text;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "resource_name" text;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "installation_revision" integer;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "revision" text;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "snapshot" text;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "passphrase_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "share_source" ON "core"."shares" ("app","resource_name","resource_id");