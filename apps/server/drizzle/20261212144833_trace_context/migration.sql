ALTER TABLE "events"."outbox" ADD COLUMN "originating_span" text DEFAULT nullif(current_setting('envoyos.originating_span', true), '');--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD COLUMN "originating_span" text;--> statement-breakpoint
ALTER TABLE "workflows"."runs" ADD COLUMN "originating_span" text;