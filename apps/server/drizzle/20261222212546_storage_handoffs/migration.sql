CREATE TABLE "storage"."handoffs" (
	"digest" text PRIMARY KEY,
	"app" text NOT NULL,
	"owner" uuid NOT NULL,
	"object_id" uuid NOT NULL,
	"recipient" text NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"used_at" bigint
);
--> statement-breakpoint
CREATE INDEX "handoff_expiry" ON "storage"."handoffs" ("expires_at");--> statement-breakpoint
CREATE INDEX "handoff_object" ON "storage"."handoffs" ("object_id");--> statement-breakpoint
ALTER TABLE "storage"."handoffs" ADD CONSTRAINT "handoffs_object_id_objects_id_fkey" FOREIGN KEY ("object_id") REFERENCES "storage"."objects"("id") ON DELETE CASCADE;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.handoffs TO runtime;
