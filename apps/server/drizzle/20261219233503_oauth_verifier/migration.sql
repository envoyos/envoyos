-- Pending OAuth flows last five minutes and were bound to the old session column, so they cannot finish.
DELETE FROM "integrations"."authorizations";--> statement-breakpoint
ALTER TABLE "integrations"."authorizations" DROP COLUMN "session";--> statement-breakpoint
ALTER TABLE "integrations"."authorizations" ADD COLUMN "verifier" text NOT NULL;