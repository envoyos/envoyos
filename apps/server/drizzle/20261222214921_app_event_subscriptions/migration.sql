ALTER TABLE "events"."publications" ADD COLUMN "owner" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."app_links" DROP CONSTRAINT "app_links_mode", ADD CONSTRAINT "app_links_mode" CHECK ("mode" IN ('allow', 'ask', 'paused'));
--> statement-breakpoint
INSERT INTO events.subscribers (id,capacity,retries) VALUES ('apps',8,10);
