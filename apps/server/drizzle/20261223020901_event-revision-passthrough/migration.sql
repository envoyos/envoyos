-- Hand-written: drizzle-kit does not manage functions.
-- An event carries the revision its publisher gave, unchanged, because subscribers compare it with the record they
-- reload. Two topics about one record at revision 5 both say 5, and a late revision 6 never reads as newer than 7.
-- Core counts a revision only for an event published with none. Ordering comes from `occurred` and the event id.
CREATE OR REPLACE FUNCTION events.publish(p_app text, p_name text, p_resource text, p_id text, p_revision bigint,
  p_trace text DEFAULT NULL, p_correlation uuid DEFAULT NULL, p_causation uuid DEFAULT NULL,
  p_version integer DEFAULT 1, p_subscribers jsonb DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  event_id uuid := gen_random_uuid();
  instant bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  next_revision bigint;
BEGIN
  IF p_subscribers IS NULL THEN
    SELECT CASE WHEN search THEN '["live","search"]'::jsonb ELSE '["live"]'::jsonb END INTO p_subscribers
      FROM events.routes WHERE name = p_name;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Event % has no route', p_name USING ERRCODE = 'foreign_key_violation';
    END IF;
  END IF;
  IF p_revision IS NULL THEN
    INSERT INTO events.revisions AS current (app,resource,resource_id,revision)
      VALUES (p_app,p_resource,p_id,1)
      ON CONFLICT (app,resource,resource_id) DO UPDATE SET revision = current.revision + 1
      RETURNING revision INTO next_revision;
  ELSE
    INSERT INTO events.revisions AS current (app,resource,resource_id,revision)
      VALUES (p_app,p_resource,p_id,p_revision)
      ON CONFLICT (app,resource,resource_id) DO UPDATE SET revision = greatest(current.revision, excluded.revision);
    next_revision := p_revision;
  END IF;
  INSERT INTO events.outbox (id,app,name,resource,resource_id,revision,version,occurred,trace,correlation,causation,payload)
    VALUES (event_id,p_app,p_name,p_resource,p_id,next_revision,p_version,instant,
      coalesce(p_trace,nullif(current_setting('workspace.trace',true),''),replace(event_id::text,'-','')),
      coalesce(p_correlation,event_id),p_causation,jsonb_build_object('id',p_id));
  INSERT INTO events.deliveries(event,subscriber,due)
    SELECT event_id, value, instant FROM jsonb_array_elements_text(p_subscribers);
  RETURN event_id;
END;
$$;
