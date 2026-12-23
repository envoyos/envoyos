-- Hand-written: drizzle-kit does not manage functions.
-- events.publish keeps a given revision unchanged, so an update or delete that passed created_at + 1 never read as
-- newer than the record's last event. Updates and hard deletes now pass none, and Core counts on from the stored revision.
CREATE OR REPLACE FUNCTION events.object_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.deleted_at IS NULL THEN
      PERFORM events.publish(OLD.app, 'storage.object.deleted', 'file', OLD.id::text, NULL);
    END IF;
  ELSIF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    -- Matches the revision the search provider enumerates for a removed file.
    PERFORM events.publish(NEW.app, 'storage.object.deleted', 'file', NEW.id::text, greatest(NEW.created_at + 1, NEW.deleted_at));
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'storage.object.created', 'file', NEW.id::text, greatest(1, NEW.created_at));
  ELSIF NEW IS DISTINCT FROM OLD THEN
    PERFORM events.publish(NEW.app, 'storage.object.updated', 'file', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
