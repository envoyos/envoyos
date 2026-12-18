CREATE TABLE "storage"."placement" (
	"id" text PRIMARY KEY,
	"destination" text NOT NULL,
	"state" text NOT NULL,
	"revision" uuid NOT NULL,
	"blocked_until" bigint,
	"reason" text
);

--> statement-breakpoint
INSERT INTO storage.placement (id, destination, state, revision) VALUES ('files', 'local', 'ready', gen_random_uuid());
--> statement-breakpoint
GRANT SELECT, UPDATE ON storage.placement TO runtime;
