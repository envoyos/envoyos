CREATE TABLE "ai"."connections" (
	"owner" uuid NOT NULL,
	"environment" text NOT NULL,
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai"."requests" ADD COLUMN "role" text;--> statement-breakpoint
CREATE UNIQUE INDEX "connection_name" ON "ai"."connections" ("owner","environment","name");
--> statement-breakpoint
GRANT SELECT,INSERT ON "ai"."connections" TO envoyos_runtime;
