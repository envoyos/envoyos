-- Hand-written: drizzle-kit does not manage functions. An agent matches no event while the owner has paused all
-- agents or the agent's app, so resuming does not admit the backlog. Dispatch also needs a controls row to admit
-- anything, so an owner without one matches nothing either.
CREATE OR REPLACE FUNCTION agents.plan_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO agents.pending_events (agent, revision, occurred, event)
    SELECT d.id, d.revision, NEW.occurred, NEW.id FROM agents.definitions d
    JOIN agents.controls c ON c.owner = d.owner AND NOT c.paused AND NOT (d.app = ANY(c.paused_apps))
    WHERE d.active AND d.app = NEW.app AND d.policy->>'event' = NEW.name;
  RETURN NULL;
END;
$$;
