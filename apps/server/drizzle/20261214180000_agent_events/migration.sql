CREATE TABLE "agents"."pending_events" (
	"agent" uuid,
	"revision" integer,
	"occurred" bigint,
	"event" uuid,
	CONSTRAINT "pending_events_pkey" PRIMARY KEY("agent","revision","occurred","event")
);
--> statement-breakpoint
CREATE INDEX "agent_pending_event" ON "agents"."pending_events" ("event");--> statement-breakpoint
ALTER TABLE "agents"."pending_events" ADD CONSTRAINT "pending_events_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON agents.pending_events TO runtime;
--> statement-breakpoint
CREATE FUNCTION agents.plan_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO agents.pending_events (agent, revision, occurred, event)
    SELECT id, revision, NEW.occurred, NEW.id FROM agents.definitions
    WHERE active AND app = NEW.app AND policy->>'event' = NEW.name;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER plan_agent_events AFTER INSERT ON events.outbox
FOR EACH ROW EXECUTE FUNCTION agents.plan_events();
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON agents.pending_events
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('agents');
--> statement-breakpoint
-- Preserve undelivered work without replaying events admitted by the previous scheduler.
INSERT INTO agents.pending_events (agent, revision, occurred, event)
  SELECT d.id, d.revision, e.occurred, e.id
  FROM agents.definitions d JOIN events.outbox e ON e.app = d.app AND e.name = d.policy->>'event'
  WHERE d.active AND (e.occurred, e.id) > (d."eventAfter", d."lastEvent")
  ON CONFLICT DO NOTHING;
