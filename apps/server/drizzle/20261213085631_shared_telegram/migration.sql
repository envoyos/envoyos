CREATE TABLE "tide"."telegram_threads" (
	"user_id" uuid PRIMARY KEY,
	"link" uuid NOT NULL,
	"conversation_id" uuid
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_codes" (
	"owner" uuid PRIMARY KEY,
	"hash" text NOT NULL UNIQUE,
	"expires" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications"."telegram_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner" uuid NOT NULL UNIQUE,
	"chat_id" text NOT NULL UNIQUE,
	"telegram_user_id" text NOT NULL,
	"name" text,
	"linked_at" bigint NOT NULL
);
--> statement-breakpoint
DROP TABLE "tide"."telegram_link_codes";--> statement-breakpoint
DROP TABLE "tide"."telegram_links";--> statement-breakpoint
ALTER TABLE "tide"."telegram_threads" ADD CONSTRAINT "telegram_threads_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "tide"."users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_threads" ADD CONSTRAINT "telegram_threads_link_telegram_links_id_fkey" FOREIGN KEY ("link") REFERENCES "notifications"."telegram_links"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tide"."telegram_threads" ADD CONSTRAINT "telegram_threads_ELd1Ic66LzQY_fkey" FOREIGN KEY ("user_id","conversation_id") REFERENCES "tide"."conversations"("user_id","id");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_codes, notifications.telegram_links, tide.telegram_threads TO envoyos_runtime;
