CREATE TABLE "core"."demo_items" (
	"id" uuid PRIMARY KEY,
	"grant" uuid NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."devices" (
	"id" uuid PRIMARY KEY,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"app" text NOT NULL,
	"actions" text[] NOT NULL,
	"resource" uuid,
	"code_digest" text UNIQUE,
	"poll_digest" text UNIQUE,
	"polls" integer DEFAULT 0 NOT NULL,
	"next_poll" bigint NOT NULL,
	"pair_until" bigint NOT NULL,
	"owner" text,
	"token_digest" text UNIQUE,
	"expires" bigint,
	"last_use" bigint,
	"revoked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."guests" (
	"id" text PRIMARY KEY,
	"disabled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."invitations" (
	"id" uuid PRIMARY KEY,
	"owner" text NOT NULL,
	"label" text NOT NULL,
	"app" text NOT NULL,
	"role" text NOT NULL,
	"digest" text UNIQUE,
	"guest_id" text,
	"redeem_until" bigint NOT NULL,
	"expires" bigint NOT NULL,
	"confirmed" boolean DEFAULT false NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."passkey_challenges" (
	"challenge" text PRIMARY KEY,
	"mode" text NOT NULL,
	"subject" uuid,
	"proof" text,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."passkeys" (
	"id" text PRIMARY KEY,
	"subject" uuid NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."owner" (
	"singleton" boolean PRIMARY KEY DEFAULT true,
	"id" uuid NOT NULL UNIQUE,
	"bootstrap" text,
	"expires_at" bigint,
	CONSTRAINT "single_owner" CHECK ("singleton")
);
--> statement-breakpoint
CREATE TABLE "core"."recovery_codes" (
	"digest" text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE "core"."identity_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"decision" text NOT NULL,
	"at" bigint NOT NULL,
	"trace" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."session_families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"digest" text NOT NULL UNIQUE,
	"subject" uuid NOT NULL,
	"kind" text NOT NULL,
	"verified" bigint NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."authorization_codes" (
	"state" text PRIMARY KEY,
	"app" text NOT NULL,
	"seed" text NOT NULL,
	"callback" text NOT NULL,
	"challenge" text NOT NULL,
	"code" text,
	"family" uuid,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."app_sessions" (
	"digest" text PRIMARY KEY,
	"family" uuid NOT NULL,
	"host" text NOT NULL,
	"app" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."credentials" (
	"id" uuid PRIMARY KEY,
	"owner" uuid NOT NULL,
	"service" text NOT NULL,
	"purpose" text NOT NULL,
	"version" text NOT NULL,
	"suspended" boolean DEFAULT false NOT NULL,
	"ciphertext" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."share_sessions" (
	"digest" text PRIMARY KEY,
	"share_id" uuid NOT NULL,
	"expires_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."share_uploads" (
	"id" uuid PRIMARY KEY,
	"share_id" uuid NOT NULL,
	"content" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core"."shares" (
	"id" uuid PRIMARY KEY,
	"app" text NOT NULL,
	"resource_id" uuid NOT NULL,
	"version" text NOT NULL,
	"audience" text NOT NULL,
	"guest_id" text,
	"actions" text[] NOT NULL,
	"token_digest" text,
	"password_hash" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"retry_at" bigint DEFAULT 0 NOT NULL,
	"limit" integer,
	"uses" integer DEFAULT 0 NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint
);
--> statement-breakpoint
CREATE INDEX "demo_grant" ON "core"."demo_items" ("grant");--> statement-breakpoint
CREATE INDEX "devices_pair_until" ON "core"."devices" ("pair_until");--> statement-breakpoint
CREATE INDEX "invitations_recipient" ON "core"."invitations" ("guest_id","app");--> statement-breakpoint
CREATE INDEX "passkey_expiration" ON "core"."passkey_challenges" ("expires_at");--> statement-breakpoint
CREATE INDEX "passkeys_subject" ON "core"."passkeys" ("subject");--> statement-breakpoint
CREATE INDEX "session_family" ON "core"."app_sessions" ("family");--> statement-breakpoint
CREATE INDEX "share_sessions_expiry" ON "core"."share_sessions" ("expires_at");--> statement-breakpoint
CREATE INDEX "share_uploads_reference" ON "core"."share_uploads" ("share_id");--> statement-breakpoint
ALTER TABLE "core"."demo_items" ADD CONSTRAINT "demo_items_grant_invitations_id_fkey" FOREIGN KEY ("grant") REFERENCES "core"."invitations"("id");--> statement-breakpoint
ALTER TABLE "core"."invitations" ADD CONSTRAINT "invitations_guest_id_guests_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "core"."guests"("id");--> statement-breakpoint
ALTER TABLE "core"."authorization_codes" ADD CONSTRAINT "authorization_codes_family_session_families_id_fkey" FOREIGN KEY ("family") REFERENCES "core"."session_families"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."app_sessions" ADD CONSTRAINT "app_sessions_family_session_families_id_fkey" FOREIGN KEY ("family") REFERENCES "core"."session_families"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."share_sessions" ADD CONSTRAINT "share_sessions_share_id_shares_id_fkey" FOREIGN KEY ("share_id") REFERENCES "core"."shares"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "core"."share_uploads" ADD CONSTRAINT "share_uploads_share_id_shares_id_fkey" FOREIGN KEY ("share_id") REFERENCES "core"."shares"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.identity_audit TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.demo_items, core.devices, core.guests, core.invitations, core.passkey_challenges, core.passkeys, core.owner, core.recovery_codes, core.session_families, core.authorization_codes, core.app_sessions, core.credentials, core.share_sessions, core.share_uploads, core.shares TO envoyos_runtime;
