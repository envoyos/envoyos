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
