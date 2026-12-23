-- Hand-written: drizzle-kit does not manage functions.
-- A rule names its source app by manifest id and pins that app's publisher. The event names the installation that
-- published it, so the trigger matches the rule through the installation's id, slug and publisher. A reinstall of the
-- same app keeps its rules, and another publisher's app under the same id matches none of them.
CREATE OR REPLACE FUNCTION events.plan_automations() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Compare as uuid so the lookup uses the primary key. A text comparison scanned storage.objects on every event.
  IF NEW.name = 'storage.object.created' THEN
    IF EXISTS (
      SELECT 1 FROM storage.objects WHERE id = NEW.resource_id::uuid AND app = NEW.app AND source_id IS NOT NULL
    ) THEN RETURN NULL; END IF;
  END IF;

  INSERT INTO events.automations (rule,event,revision,created,due)
    SELECT r.id, NEW.id, r.revision, NEW.occurred, NEW.occurred
    FROM core.installations i
    JOIN events.rules r ON r.source = i.slug AND r.pins -> r.source ->> 'publisher' = i.publisher
    WHERE i.id::text = NEW.app AND r.topic = NEW.name AND r.version = NEW.version AND NOT r.paused
    ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
