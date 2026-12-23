CREATE SCHEMA "alpha";
--> statement-breakpoint
CREATE SCHEMA "beta";
--> statement-breakpoint
CREATE SCHEMA "demo";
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
CREATE TABLE "demo"."items" (
	"id" uuid PRIMARY KEY,
	"grant" uuid NOT NULL,
	"message" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "demo_grant" ON "demo"."items" ("grant");--> statement-breakpoint
ALTER TABLE "demo"."items" ADD CONSTRAINT "items_grant_invitations_id_fkey" FOREIGN KEY ("grant") REFERENCES "core"."invitations"("id");
--> statement-breakpoint
-- Hand-written part of the fixture baseline. `pnpm db:baseline` appends this file to the migration that drizzle-kit
-- generates from apps/server/src/modules/fixtures/Schema.ts, so keep only what Drizzle cannot express here.

-- Drizzle does not manage grants. The runtime reads and writes every fixture table.
GRANT USAGE ON SCHEMA alpha, beta, demo TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON alpha.items, beta.items, demo.items TO runtime;
--> statement-breakpoint
-- Drizzle does not manage functions or triggers. Each item change publishes an event through Core's outbox.
CREATE FUNCTION events.fixture_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM events.publish(TG_TABLE_SCHEMA, 'fixture.item.deleted', 'item', OLD.id::text, 2);
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(TG_TABLE_SCHEMA, 'fixture.item.created', 'item', NEW.id::text, NULL);
  ELSIF NEW.message IS DISTINCT FROM OLD.message THEN
    PERFORM events.publish(TG_TABLE_SCHEMA, 'fixture.item.updated', 'item', NEW.id::text, 2);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER item_events AFTER INSERT OR UPDATE OR DELETE ON alpha.items
FOR EACH ROW EXECUTE FUNCTION events.fixture_item();
--> statement-breakpoint
CREATE TRIGGER item_events AFTER INSERT OR UPDATE OR DELETE ON beta.items
FOR EACH ROW EXECUTE FUNCTION events.fixture_item();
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

