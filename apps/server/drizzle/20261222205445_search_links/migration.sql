CREATE TABLE "search"."links" (
	"app" text,
	"kind" text,
	"id" text,
	"relation" text,
	"target_app" text,
	"target_kind" text,
	"target_id" text,
	"owner" text,
	CONSTRAINT "links_pkey" PRIMARY KEY("app","kind","id","relation","target_app","target_kind","target_id","owner")
);
--> statement-breakpoint
CREATE INDEX "links_target" ON "search"."links" ("target_app","target_kind","target_id","owner");--> statement-breakpoint
ALTER TABLE "search"."links" ADD CONSTRAINT "links_app_kind_id_documents_app_kind_id_fkey" FOREIGN KEY ("app","kind","id") REFERENCES "search"."documents"("app","kind","id") ON DELETE CASCADE;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON search.links TO runtime;
