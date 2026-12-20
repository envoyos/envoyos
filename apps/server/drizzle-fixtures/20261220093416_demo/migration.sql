CREATE SCHEMA "demo";
--> statement-breakpoint
CREATE TABLE "demo"."items" (
	"id" uuid PRIMARY KEY,
	"grant" uuid NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "demo_grant" ON "demo"."items" ("grant");--> statement-breakpoint
ALTER TABLE "demo"."items" ADD CONSTRAINT "items_grant_invitations_id_fkey" FOREIGN KEY ("grant") REFERENCES "core"."invitations"("id");--> statement-breakpoint
GRANT USAGE ON SCHEMA demo TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON demo.items TO runtime;
--> statement-breakpoint
-- Core's publish routes only Core resources to search, so demo events name their subscribers.
CREATE FUNCTION events.demo_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invitation uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD."grant" ELSE NEW."grant" END;
  application text;
  subscribers jsonb := '["live","search"]'::jsonb;
BEGIN
  SELECT app INTO STRICT application FROM core.invitations WHERE id = invitation;
  IF TG_OP = 'DELETE' THEN
    PERFORM events.publish(application, 'demo.resource.deleted', 'demo', OLD.id::text, 2, p_subscribers => subscribers);
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(application, 'demo.resource.created', 'demo', NEW.id::text, NULL, p_subscribers => subscribers);
  ELSIF NEW.message IS DISTINCT FROM OLD.message THEN
    PERFORM events.publish(application, 'demo.resource.updated', 'demo', NEW.id::text, 2, p_subscribers => subscribers);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER demo_events AFTER INSERT OR UPDATE OR DELETE ON demo.items
FOR EACH ROW EXECUTE FUNCTION events.demo_changed();
--> statement-breakpoint
-- A revoked grant hides its records, so search and live readers drop them.
CREATE FUNCTION events.demo_grant_revoked() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM events.publish(NEW.app, 'demo.resource.deleted', 'demo', item.id::text, 2,
    p_subscribers => '["live","search"]'::jsonb)
    FROM demo.items item WHERE item."grant" = NEW.id ORDER BY item.id;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER demo_grant_revoked AFTER UPDATE OF revoked ON core.invitations
FOR EACH ROW WHEN (NEW.revoked AND OLD.revoked IS NOT TRUE AND OLD.confirmed)
EXECUTE FUNCTION events.demo_grant_revoked();
