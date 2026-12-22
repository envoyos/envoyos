ALTER TABLE "core"."devices" ADD COLUMN "installation" uuid;--> statement-breakpoint
ALTER TABLE "core"."devices" ADD COLUMN "scopes" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "devices_installation" ON "core"."devices" ("installation");--> statement-breakpoint
ALTER TABLE "core"."devices" DROP CONSTRAINT "devices_kind", ADD CONSTRAINT "devices_kind" CHECK ("kind" IN ('terminal', 'device', 'service', 'agent', 'worker', 'app'));--> statement-breakpoint
-- Hand-written: @envoyos/identity cannot import `installations`, as for `workspace_grants`. Purging an installation
-- deletes its paired devices.
ALTER TABLE "core"."devices" ADD CONSTRAINT "devices_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;--> statement-breakpoint
-- Hand-written: tell the installation's watch when one of its devices' tokens stops working, through revocation,
-- rotation or account recovery. The payload is 'device:<installation>:<device>' on the existing envoyos_work channel.
CREATE FUNCTION core.notify_device_revoked() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'device:' || OLD.installation::text || ':' || OLD.id::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_device_revoked AFTER UPDATE OF token_digest, revoked ON core.devices
FOR EACH ROW WHEN (
  OLD.installation IS NOT NULL AND OLD.token_digest IS NOT NULL AND
  (NEW.token_digest IS DISTINCT FROM OLD.token_digest OR (NEW.revoked AND NOT OLD.revoked))
) EXECUTE FUNCTION core.notify_device_revoked();
