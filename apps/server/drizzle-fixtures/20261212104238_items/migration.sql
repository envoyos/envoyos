CREATE SCHEMA "alpha";
--> statement-breakpoint
CREATE SCHEMA "beta";
--> statement-breakpoint
CREATE TABLE "alpha"."items" (
	"id" uuid PRIMARY KEY,
	"message" text NOT NULL,
	"embedding" vector(3)
);
--> statement-breakpoint
CREATE TABLE "beta"."items" (
	"id" uuid PRIMARY KEY,
	"message" text NOT NULL,
	"embedding" vector(3)
);
--> statement-breakpoint
GRANT USAGE ON SCHEMA alpha, beta TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON alpha.items, beta.items TO envoyos_runtime;
