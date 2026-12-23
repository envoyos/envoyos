-- Withdrawal clears every row of a withdrawn document: its links, vectors and embedding queue rows, not only the
-- document. The queue has no foreign key to documents, and a withdrawal updates rather than deletes, so no cascade
-- reaches them. A release that only changes `resources` withdraws the kinds it dropped, not the whole app. Drizzle
-- does not manage trigger functions, so this one is replaced by hand.
CREATE OR REPLACE FUNCTION core.withdraw_projection() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  kept text[];
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM search.embedding_queue WHERE app = OLD.id::text;
    DELETE FROM search.documents WHERE app = OLD.id::text;
    RETURN OLD;
  END IF;
  IF NEW.status <> 'removed'
    AND (OLD.grants ? 'search.index') = (NEW.grants ? 'search.index')
    AND (OLD.grants ? 'search.content') = (NEW.grants ? 'search.content')
    AND (OLD.grants ? 'search.semantic') = (NEW.grants ? 'search.semantic')
  THEN
    IF OLD.release->'manifest'->'resources' IS NOT DISTINCT FROM NEW.release->'manifest'->'resources' THEN
      RETURN NEW;
    END IF;
    SELECT coalesce(array_agg(resource->>'name'), '{}') INTO kept
      FROM jsonb_array_elements(coalesce(NEW.release->'manifest'->'resources', '[]'::jsonb)) AS resource;
  END IF;
  -- `kept` is null when grants or status changed, so every kind is withdrawn. A grant change can reproject the same
  -- revision. An actual deletion must remain final.
  UPDATE search.documents SET deleted=true, title='', body='', digest='', withdrawn=true
    WHERE app=NEW.id::text AND NOT deleted AND (kept IS NULL OR kind <> ALL(kept));
  DELETE FROM search.links WHERE app=NEW.id::text AND (kept IS NULL OR kind <> ALL(kept));
  DELETE FROM search.embeddings WHERE app=NEW.id::text AND (kept IS NULL OR kind <> ALL(kept));
  DELETE FROM search.embedding_queue WHERE app=NEW.id::text AND (kept IS NULL OR kind <> ALL(kept));
  RETURN NEW;
END $$;
