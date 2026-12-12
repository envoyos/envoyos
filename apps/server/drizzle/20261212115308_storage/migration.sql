CREATE SCHEMA "storage";
--> statement-breakpoint
CREATE TABLE "storage"."events" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"created_at" bigint NOT NULL,
	"published_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."moves" (
	"id" uuid PRIMARY KEY,
	"blob_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_key" text NOT NULL,
	"destination" text NOT NULL,
	"destination_key" text NOT NULL,
	"state" text NOT NULL,
	"created_at" bigint NOT NULL,
	"retain_until" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."blobs" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"location" text NOT NULL,
	"key" text NOT NULL,
	"created_at" bigint NOT NULL,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."objects" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"previous_id" uuid,
	"source_id" uuid,
	"variant" text,
	"collection_id" uuid,
	"blob_id" uuid NOT NULL,
	"root_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint,
	"deleted_at" bigint
);
--> statement-breakpoint
CREATE TABLE "storage"."quotas" (
	"app" text,
	"owner" text,
	"limit_bytes" bigint NOT NULL,
	CONSTRAINT "quotas_pkey" PRIMARY KEY("app","owner")
);
--> statement-breakpoint
CREATE TABLE "storage"."upload_parts" (
	"upload_id" uuid,
	"number" integer,
	"etag" text NOT NULL,
	"bytes" integer NOT NULL,
	CONSTRAINT "upload_parts_pkey" PRIMARY KEY("upload_id","number")
);
--> statement-breakpoint
CREATE TABLE "storage"."uploads" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"owner" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"name" text NOT NULL,
	"media_type" text NOT NULL,
	"previous_id" uuid,
	"source_id" uuid,
	"variant" text,
	"collection_id" uuid,
	"object_id" uuid NOT NULL UNIQUE,
	"principal" text NOT NULL,
	"drop_id" uuid,
	"key_digest" text NOT NULL,
	"request_digest" text NOT NULL,
	"temporary" boolean NOT NULL,
	"location" text NOT NULL,
	"key" text NOT NULL,
	"provider_id" text,
	"candidate_key" text,
	"part_size" integer NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"state" text NOT NULL,
	"cleaned_at" bigint
);
--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "resource_type" text DEFAULT 'text' NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "max_bytes" bigint DEFAULT 1073741824 NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "max_files" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
CREATE INDEX "storage_dispatch" ON "storage"."events" ("published_at","created_at");--> statement-breakpoint
CREATE INDEX "move_blob" ON "storage"."moves" ("blob_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "blob_content" ON "storage"."blobs" ("app","owner","sha256","bytes") WHERE "deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "blob_location" ON "storage"."blobs" ("location","key");--> statement-breakpoint
CREATE UNIQUE INDEX "object_version" ON "storage"."objects" ("root_id","version");--> statement-breakpoint
CREATE INDEX "object_usage" ON "storage"."objects" ("app","owner","deleted_at");--> statement-breakpoint
CREATE INDEX "object_blob" ON "storage"."objects" ("blob_id");--> statement-breakpoint
CREATE INDEX "object_derivatives" ON "storage"."objects" ("source_id","variant");--> statement-breakpoint
CREATE INDEX "object_collection" ON "storage"."objects" ("collection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "upload_retry" ON "storage"."uploads" ("app","owner","principal","key_digest");--> statement-breakpoint
CREATE INDEX "upload_expiry" ON "storage"."uploads" ("state","expires_at");--> statement-breakpoint
CREATE INDEX "upload_drop" ON "storage"."uploads" ("drop_id","state");--> statement-breakpoint
CREATE UNIQUE INDEX "upload_location" ON "storage"."uploads" ("location","key");--> statement-breakpoint
CREATE INDEX "upload_candidate" ON "storage"."uploads" ("candidate_key");--> statement-breakpoint
ALTER TABLE "storage"."moves" ADD CONSTRAINT "moves_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_blob_id_blobs_id_fkey" FOREIGN KEY ("blob_id") REFERENCES "storage"."blobs"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_source_id_objects_id_fkey" FOREIGN KEY ("source_id") REFERENCES "storage"."objects"("id");--> statement-breakpoint
ALTER TABLE "storage"."objects" ADD CONSTRAINT "objects_previous_id_objects_id_fkey" FOREIGN KEY ("previous_id") REFERENCES "storage"."objects"("id");--> statement-breakpoint
ALTER TABLE "storage"."upload_parts" ADD CONSTRAINT "upload_parts_upload_id_uploads_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "storage"."uploads"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT USAGE ON SCHEMA storage TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.moves, storage.blobs, storage.objects, storage.quotas, storage.upload_parts, storage.uploads TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (published_at) ON storage.events TO envoyos_runtime;
