ALTER TABLE "events"."automations" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "events"."automations" ADD COLUMN "failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "events"."rules" ALTER COLUMN "source" SET DATA TYPE text USING "source"::text;