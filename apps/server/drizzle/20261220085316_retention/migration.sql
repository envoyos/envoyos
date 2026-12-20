CREATE TABLE "core"."retention_runs" (
	"target" text PRIMARY KEY,
	"ran_at" bigint NOT NULL,
	"deleted" bigint NOT NULL,
	"complete" boolean NOT NULL,
	"failure" text
);
--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD COLUMN "credential" uuid;--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD COLUMN "link" uuid;--> statement-breakpoint
UPDATE "notifications"."channels" AS "c" SET "link" = "c"."destination" WHERE "c"."kind" = 'telegram' AND EXISTS (SELECT 1 FROM "notifications"."telegram_links" AS "l" WHERE "l"."id" = "c"."destination");--> statement-breakpoint
UPDATE "notifications"."channels" AS "c" SET "credential" = "c"."destination" WHERE "c"."kind" <> 'telegram' AND EXISTS (SELECT 1 FROM "core"."credentials" AS "v" WHERE "v"."id" = "c"."destination");--> statement-breakpoint
UPDATE "notifications"."channels" SET "disabled" = floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint WHERE "credential" IS NULL AND "link" IS NULL AND "disabled" IS NULL;--> statement-breakpoint
ALTER TABLE "notifications"."channels" DROP COLUMN "destination";--> statement-breakpoint
ALTER TABLE "core"."idempotency" ALTER COLUMN "created_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "core"."idempotency" ALTER COLUMN "created_at" SET DATA TYPE bigint USING (extract(epoch FROM "created_at") * 1000)::bigint;--> statement-breakpoint
CREATE INDEX "idempotency_created" ON "core"."idempotency" ("created_at");--> statement-breakpoint
CREATE INDEX "automation_event" ON "events"."automations" ("event");--> statement-breakpoint
CREATE INDEX "channels_credential" ON "notifications"."channels" ("credential");--> statement-breakpoint
CREATE INDEX "channels_link" ON "notifications"."channels" ("link");--> statement-breakpoint
CREATE INDEX "receipts_finished" ON "notifications"."receipts" ("finished");--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD CONSTRAINT "channels_credential_credentials_id_fkey" FOREIGN KEY ("credential") REFERENCES "core"."credentials"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD CONSTRAINT "channels_link_telegram_links_id_fkey" FOREIGN KEY ("link") REFERENCES "notifications"."telegram_links"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "notifications"."channels" ADD CONSTRAINT "channels_target" CHECK (case when "kind" = 'telegram'
      then "credential" is null and ("link" is not null or "disabled" is not null)
      else "link" is null and ("credential" is not null or "disabled" is not null) end);