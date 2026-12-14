ALTER TABLE "core"."invitations" ADD COLUMN "created_at" bigint;--> statement-breakpoint
ALTER TABLE "core"."shares" ADD COLUMN "created_at" bigint;--> statement-breakpoint
CREATE INDEX "identity_audit_page" ON "core"."identity_audit" ("at","id");--> statement-breakpoint
UPDATE core.invitations AS invitation SET created_at = (
  SELECT min(at) FROM core.identity_audit WHERE target = invitation.id::text AND action = 'invitation.create'
);
--> statement-breakpoint
UPDATE core.shares AS share SET created_at = (
  SELECT min(at) FROM core.identity_audit WHERE target = share.id::text AND action IN ('share.create', 'share.publish')
);
--> statement-breakpoint
GRANT DELETE ON core.security_limits TO runtime;
