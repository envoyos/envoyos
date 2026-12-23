-- Withdrawal marks a document with `withdrawn` instead of overwriting `local_path` with a sentinel, so the path column
-- holds only paths. Drizzle does not manage these trigger functions, so they are replaced by hand.
CREATE OR REPLACE FUNCTION core.withdraw_projection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM search.documents WHERE app = OLD.id::text;
    RETURN OLD;
  END IF;
  IF NEW.status <> 'removed'
    AND (OLD.grants ? 'search.index') = (NEW.grants ? 'search.index')
    AND (OLD.grants ? 'search.content') = (NEW.grants ? 'search.content')
    AND (OLD.grants ? 'search.semantic') = (NEW.grants ? 'search.semantic')
    AND OLD.release->'manifest'->'resources' IS NOT DISTINCT FROM NEW.release->'manifest'->'resources'
  THEN RETURN NEW;
  END IF;
  -- A grant change can reproject the same revision. An actual deletion must remain final.
  UPDATE search.documents SET deleted=true, title='', body='', digest='', withdrawn=true
    WHERE app=NEW.id::text AND NOT deleted;
  DELETE FROM search.embeddings WHERE app=NEW.id::text;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION search.publish_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows USING (app, kind, id)
    WHERE (new_rows.delivered_to IS NULL AND old_rows.delivered_to IS NOT NULL)
      OR (new_rows.withdrawn AND NOT old_rows.withdrawn)
  ) THEN
    PERFORM pg_notify('envoyos_work', 'search.publish');
  END IF;
  RETURN NULL;
END
$$;
