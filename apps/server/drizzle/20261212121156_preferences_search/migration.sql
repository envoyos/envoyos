CREATE SCHEMA "search";
--> statement-breakpoint
CREATE TABLE "core"."setting_overrides" (
	"owner" uuid,
	"key" text,
	"scope" text,
	"target" text,
	"version" integer NOT NULL,
	"revision" bigint NOT NULL,
	"value" jsonb NOT NULL,
	CONSTRAINT "setting_overrides_pkey" PRIMARY KEY("owner","key","scope","target")
);
--> statement-breakpoint
CREATE TABLE "core"."setting_revisions" (
	"owner" uuid,
	"key" text,
	"revision" bigint NOT NULL,
	CONSTRAINT "setting_revisions_pkey" PRIMARY KEY("owner","key")
);
--> statement-breakpoint
CREATE TABLE "search"."documents" (
	"app" text,
	"kind" text,
	"id" text,
	"owner" text NOT NULL,
	"revision" bigint NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"digest" text NOT NULL,
	"deleted" boolean NOT NULL,
	"indexed_at" bigint NOT NULL,
	CONSTRAINT "documents_pkey" PRIMARY KEY("app","kind","id")
);
--> statement-breakpoint
CREATE TABLE "search"."embeddings" (
	"app" text,
	"kind" text,
	"id" text,
	"model" text,
	"dimension" integer NOT NULL,
	"digest" text NOT NULL,
	"embedding" vector NOT NULL,
	CONSTRAINT "embeddings_pkey" PRIMARY KEY("model","app","kind","id")
);
--> statement-breakpoint
CREATE TABLE "search"."rebuilds" (
	"model" text PRIMARY KEY,
	"registry" text NOT NULL,
	"provider" integer NOT NULL,
	"cursor" text,
	"phase" text NOT NULL,
	"processed" integer NOT NULL,
	"failed" integer NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search"."state" (
	"id" integer PRIMARY KEY,
	"active" text NOT NULL,
	"generation" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."security_limits" (
	"bucket" text PRIMARY KEY,
	"until" bigint NOT NULL,
	"used" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX "search_scope" ON "search"."documents" ("owner","app","kind");--> statement-breakpoint
CREATE INDEX "search_terms" ON "search"."documents" USING gin (to_tsvector('english', "title" || ' ' || "body"));--> statement-breakpoint
CREATE INDEX "search_title" ON "search"."documents" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "search"."embeddings" ADD CONSTRAINT "embeddings_app_kind_id_documents_app_kind_id_fkey" FOREIGN KEY ("app","kind","id") REFERENCES "search"."documents"("app","kind","id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT USAGE ON SCHEMA search TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.setting_revisions, core.setting_overrides, search.documents, search.embeddings, search.state, search.rebuilds TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.security_limits TO envoyos_runtime;
