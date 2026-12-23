-- Hand-written part of the Core baseline. `pnpm db:baseline` appends this file to the migration drizzle-kit generates
-- from the schemas in drizzle.config.ts. Keep only what Drizzle cannot express, and create each object after
-- everything it references. Plain SQL bodies are checked when created, PL/pgSQL bodies when first run.

-- Drizzle cannot declare these keys: @envoyos/identity cannot import `installations` from @envoyos/applications, which
-- depends on it. Deleting an installation removes its guest grants and paired devices.
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "core"."devices" ADD CONSTRAINT "devices_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;
--> statement-breakpoint

-- Drizzle has no seed rows. Events need their subscribers and routes before the first publish. Records.test.ts keeps
-- the routes equal to `lifecycle` in core/events/src/Lifecycle.ts.
INSERT INTO events.subscribers (id, capacity, retries) VALUES
  ('live', 16, 3),
  ('search', 4, 5),
  ('search.rebuild', 2, 3),
  ('webhooks', 4, 5),
  ('inbox', 4, 5),
  ('apps', 8, 10);
--> statement-breakpoint
INSERT INTO events.routes (name, resource, search, webhooks, inbox) VALUES
  ('agent.run.updated', 'agent', false, true, false),
  ('notification.created', 'notification', false, false, false),
  ('notification.updated', 'notification', false, false, false),
  ('webhook.received', 'webhook', false, true, false),
  ('connection.created', 'connection', false, true, false),
  ('connection.updated', 'connection', false, true, false),
  ('connection.disconnected', 'connection', false, true, false),
  ('connection.health', 'connection', false, true, false),
  ('binding.changed', 'binding', false, true, false),
  ('integration.completed', 'integration', false, true, false),
  ('integration.failed', 'integration', false, true, true),
  ('integration.approval', 'integration', false, true, true),
  ('sync.updated', 'sync', false, true, false),
  ('widget.updated', 'widget', false, true, false),
  ('application.enabled', 'application', false, true, false),
  ('application.disabled', 'application', false, true, false),
  ('identity.invitation.created', 'invitation', false, false, false),
  ('identity.invitation.accepted', 'invitation', false, false, false),
  ('identity.invitation.revoked', 'invitation', false, false, false),
  ('identity.guest.granted', 'grant', false, false, false),
  ('identity.guest.revoked', 'grant', false, false, false),
  ('identity.device.paired', 'device', false, false, false),
  ('identity.device.revoked', 'device', false, false, false),
  ('sharing.link.created', 'share', false, true, false),
  ('sharing.link.revoked', 'share', false, true, false),
  ('sharing.publication.created', 'public-file', true, true, false),
  ('sharing.publication.withdrawn', 'public-file', true, true, false),
  ('storage.object.created', 'file', true, true, false),
  ('storage.object.updated', 'file', true, true, false),
  ('storage.object.deleted', 'file', true, true, false),
  ('storage.upload.completed', 'upload', false, true, false),
  ('storage.upload.failed', 'upload', false, true, false),
  ('storage.upload.expired', 'upload', false, true, false),
  ('storage.upload.aborted', 'upload', false, true, false),
  ('workflow.run.created', 'run', false, true, false),
  ('workflow.run.started', 'run', false, true, false),
  ('workflow.run.updated', 'run', false, true, false),
  ('workflow.run.completed', 'run', false, true, false),
  ('workflow.run.failed', 'run', false, true, true),
  ('workflow.run.cancelled', 'run', false, true, false),
  ('workflow.run.timed_out', 'run', false, true, false),
  ('workflow.approval.requested', 'approval', false, true, true),
  ('workflow.approval.resolved', 'approval', false, true, false),
  ('workflow.report.published', 'report', true, true, false),
  ('workflow.report.withdrawn', 'report', true, true, false),
  ('machine.paired', 'machine', false, true, false),
  ('machine.online', 'machine', false, true, false),
  ('machine.offline', 'machine', false, true, false),
  ('machine.revoked', 'machine', false, true, false),
  ('settings.updated', 'settings', false, true, false),
  ('fixture.item.created', 'item', true, true, false),
  ('fixture.item.updated', 'item', true, true, false),
  ('fixture.item.deleted', 'item', true, true, false),
  ('demo.resource.created', 'demo', true, false, false),
  ('demo.resource.updated', 'demo', true, false, false),
  ('demo.resource.deleted', 'demo', true, false, false);
--> statement-breakpoint
-- Files start on the local destination. A relocation updates this row.
INSERT INTO storage.placement (id, destination, state, revision) VALUES ('files', 'local', 'ready', gen_random_uuid());
--> statement-breakpoint

-- Drizzle does not manage functions or triggers, so everything below is written by hand.
--
-- Every event goes through events.publish. An event carries the revision its publisher gave, unchanged, because
-- subscribers compare it with the record they reload. Core counts a revision only for an event published with none.
-- Ordering comes from `occurred` and the event id.
CREATE FUNCTION events.publish(p_app text, p_name text, p_resource text, p_id text, p_revision bigint,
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
--> statement-breakpoint

-- Core records publish their own changes from row triggers, in the transaction that makes them.
CREATE FUNCTION events.invitation_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.created', 'invitation', NEW.id::text, NULL);
  END IF;
  IF NEW.guest_id IS NOT NULL AND OLD.guest_id IS NULL THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.accepted', 'invitation', NEW.id::text, NULL);
  END IF;
  IF NEW.confirmed AND OLD.confirmed IS NOT TRUE AND NOT NEW.revoked THEN
    PERFORM events.publish(NEW.app, 'identity.guest.granted', 'grant', NEW.id::text, NULL);
  END IF;
  IF NEW.revoked AND OLD.revoked IS NOT TRUE THEN
    PERFORM events.publish(NEW.app, 'identity.invitation.revoked', 'invitation', NEW.id::text, NULL);
    IF OLD.confirmed THEN
      PERFORM events.publish(NEW.app, 'identity.guest.revoked', 'grant', NEW.id::text, NULL);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER invitation_events AFTER INSERT OR UPDATE ON core.invitations
FOR EACH ROW EXECUTE FUNCTION events.invitation_changed();
--> statement-breakpoint
CREATE FUNCTION events.device_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner IS NULL THEN RETURN NULL; END IF;
  IF NEW.revoked AND OLD.revoked IS NOT TRUE THEN
    PERFORM events.publish(NEW.app, 'identity.device.revoked', 'device', NEW.id::text, NULL);
    IF NEW.kind = 'worker' THEN
      PERFORM events.publish(NEW.app, 'machine.revoked', 'machine', NEW.id::text, NULL);
    END IF;
  ELSIF NEW.token_digest IS NOT NULL AND OLD.token_digest IS NULL THEN
    PERFORM events.publish(NEW.app, 'identity.device.paired', 'device', NEW.id::text, NULL);
    IF NEW.kind = 'worker' THEN
      PERFORM events.publish(NEW.app, 'machine.paired', 'machine', NEW.id::text, NULL);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER device_events AFTER INSERT OR UPDATE OF token_digest, revoked ON core.devices
FOR EACH ROW EXECUTE FUNCTION events.device_changed();
--> statement-breakpoint
CREATE FUNCTION events.machine_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF (NEW.advertised > 0) = (COALESCE(OLD.advertised, 0) > 0) THEN RETURN NULL; END IF;
  SELECT app INTO STRICT application FROM core.devices WHERE id = NEW.id;
  PERFORM events.publish(application,
    CASE WHEN NEW.advertised > 0 THEN 'machine.online' ELSE 'machine.offline' END,
    'machine', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER machine_events AFTER INSERT OR UPDATE OF advertised ON workflows.machines
FOR EACH ROW EXECUTE FUNCTION events.machine_changed();
--> statement-breakpoint
CREATE FUNCTION events.share_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.audience = 'public' THEN
    PERFORM events.publish(NEW.app,
      CASE WHEN NEW.revoked_at IS NULL THEN 'sharing.publication.created' ELSE 'sharing.publication.withdrawn' END,
      'public-file', NEW.id::text, NULL);
  ELSE
    PERFORM events.publish(NEW.app,
      CASE WHEN NEW.revoked_at IS NULL THEN 'sharing.link.created' ELSE 'sharing.link.revoked' END,
      'share', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER share_created AFTER INSERT ON core.shares
FOR EACH ROW EXECUTE FUNCTION events.share_changed();
--> statement-breakpoint
CREATE TRIGGER share_withdrawn AFTER UPDATE OF revoked_at ON core.shares
FOR EACH ROW WHEN (NEW.revoked_at IS DISTINCT FROM OLD.revoked_at)
EXECUTE FUNCTION events.share_changed();
--> statement-breakpoint
-- An update or hard delete passes no revision, so Core counts on from the stored one and the event always reads as
-- newer than the record's last.
CREATE FUNCTION events.object_changed() RETURNS trigger LANGUAGE plpgsql AS $$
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
--> statement-breakpoint
CREATE TRIGGER object_events AFTER INSERT OR UPDATE OR DELETE ON storage.objects
FOR EACH ROW EXECUTE FUNCTION events.object_changed();
--> statement-breakpoint
CREATE FUNCTION events.upload_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state IN ('completed', 'failed', 'expired', 'aborted') AND NEW.state IS DISTINCT FROM OLD.state THEN
    PERFORM events.publish(NEW.app, 'storage.upload.' || NEW.state, 'upload', NEW.id::text, NULL);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER upload_events AFTER INSERT OR UPDATE OF state ON storage.uploads
FOR EACH ROW EXECUTE FUNCTION events.upload_changed();
--> statement-breakpoint
CREATE FUNCTION events.run_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  action text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.sequence = OLD.sequence AND NEW.status = OLD.status THEN RETURN NULL; END IF;
  action := CASE
    WHEN TG_OP = 'INSERT' THEN 'created'
    WHEN NEW.status = 'running' AND OLD.status <> 'running' THEN 'started'
    WHEN NEW.status IN ('completed', 'cancelled', 'failed', 'timed_out') THEN NEW.status
    ELSE 'updated'
  END;
  PERFORM events.publish(NEW.app, 'workflow.run.' || action, 'run', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER run_events AFTER INSERT OR UPDATE OF sequence, status ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.run_changed();
--> statement-breakpoint
CREATE FUNCTION events.approval_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.decision IS NOT DISTINCT FROM OLD.decision THEN RETURN NULL; END IF;
  SELECT app INTO STRICT application FROM workflows.runs WHERE id = NEW.run;
  PERFORM events.publish(application,
    CASE WHEN NEW.decision IS NULL THEN 'workflow.approval.requested' ELSE 'workflow.approval.resolved' END,
    'approval', NEW.id::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER approval_events AFTER INSERT OR UPDATE OF decision ON workflows.approvals
FOR EACH ROW EXECUTE FUNCTION events.approval_changed();
--> statement-breakpoint
CREATE FUNCTION events.report_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  application text;
BEGIN
  IF NEW.published IS NOT DISTINCT FROM OLD.published AND NEW.compensated IS NOT DISTINCT FROM OLD.compensated THEN
    RETURN NULL;
  END IF;
  SELECT app INTO STRICT application FROM workflows.runs WHERE id = NEW.run;
  PERFORM events.publish(application,
    CASE WHEN NEW.compensated IS NULL THEN 'workflow.report.published' ELSE 'workflow.report.withdrawn' END,
    'report', NEW.run::text, NULL);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER report_events AFTER INSERT OR UPDATE OF published, compensated ON workflows.reports
FOR EACH ROW EXECUTE FUNCTION events.report_changed();
--> statement-breakpoint

-- Outbox consumers that plan work for each new event.
CREATE FUNCTION events.integration_subscribers() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  route events.routes%ROWTYPE;
BEGIN
  SELECT * INTO route FROM events.routes WHERE name = NEW.name;
  IF route.inbox THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'inbox',NEW.occurred);
  END IF;
  IF route.webhooks AND EXISTS (SELECT 1 FROM webhooks.endpoints WHERE enabled AND destination IS NOT NULL
    AND app=NEW.app AND NEW.name=ANY(events) AND since<=NEW.occurred) THEN
    INSERT INTO events.deliveries(event,subscriber,due) VALUES (NEW.id,'webhooks',NEW.occurred);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER integration_subscriptions AFTER INSERT ON events.outbox FOR EACH ROW EXECUTE FUNCTION events.integration_subscribers();
--> statement-breakpoint
-- A rule names its source app by manifest id and pins that app's publisher. The event names the installation that
-- published it, so the trigger matches the rule through the installation's id, slug and publisher. A reinstall keeps
-- its rules, and another publisher's app under the same id matches none of them.
CREATE FUNCTION events.plan_automations() RETURNS trigger LANGUAGE plpgsql AS $$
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
--> statement-breakpoint
CREATE TRIGGER plan_automations AFTER INSERT ON events.outbox
FOR EACH ROW EXECUTE FUNCTION events.plan_automations();
--> statement-breakpoint
-- An agent matches no event while the owner has paused all agents or the agent's app, so resuming does not admit the
-- backlog. Dispatch also needs a controls row, so an owner without one matches nothing.
CREATE FUNCTION agents.plan_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO agents.pending_events (agent, revision, occurred, event)
    SELECT d.id, d.revision, NEW.occurred, NEW.id FROM agents.definitions d
    JOIN agents.controls c ON c.owner = d.owner AND NOT c.paused AND NOT (d.app = ANY(c.paused_apps))
    WHERE d.active AND d.app = NEW.app AND d.policy->>'event' = NEW.name;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER plan_agent_events AFTER INSERT ON events.outbox
FOR EACH ROW EXECUTE FUNCTION agents.plan_events();
--> statement-breakpoint

-- Withdrawal clears every row of a withdrawn document: its links, vectors and embedding queue rows. The queue has no
-- foreign key to documents, and a withdrawal updates rather than deletes, so no cascade reaches them. A release that
-- only changes `resources` withdraws the kinds it dropped, not the whole app.
CREATE FUNCTION core.withdraw_projection() RETURNS trigger LANGUAGE plpgsql AS $$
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
--> statement-breakpoint
CREATE TRIGGER withdraw_projection AFTER UPDATE OR DELETE ON core.installations
  FOR EACH ROW EXECUTE FUNCTION core.withdraw_projection();
--> statement-breakpoint

-- Wake-ups. Each background task listens on the `envoyos_work` channel and finds its work with a query, so a NOTIFY
-- only shortens its sleep. Without one, new rows wait for the task's own due time or the scheduler's idle ceiling.
-- TG_ARGV[0] names the key.
CREATE FUNCTION events.wake_scheduler() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', TG_ARGV[0]);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON events.automations
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('automations');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON agents.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('agents');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON agents.pending_events
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('agents');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON notifications.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('notifications');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON webhooks.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('webhooks');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON integrations.syncs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('sync');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON search.embedding_queue
FOR EACH STATEMENT EXECUTE FUNCTION events.wake_scheduler('search.embed');
--> statement-breakpoint
CREATE TRIGGER wake_toolflows AFTER INSERT OR UPDATE OF enabled, trigger, next_at ON workflows.tool_flows
FOR EACH STATEMENT EXECUTE FUNCTION events.wake_scheduler('toolflows');
--> statement-breakpoint
-- Queue delivery listens on `workflows.queue` and schedule ticks on `workflows.schedules`. Recovery, sweep and machine
-- expiry keep `workflows`, because any run change can move their next due time. Installation changes wake both
-- schedules and recovery.
CREATE TRIGGER wake_scheduler AFTER INSERT ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows');
--> statement-breakpoint
CREATE TRIGGER wake_queue AFTER INSERT ON workflows.runs
FOR EACH ROW WHEN (NEW.installation_revision IS NULL) EXECUTE FUNCTION events.wake_scheduler('workflows.queue');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT OR UPDATE OF revision ON workflows.schedules
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows.schedules');
--> statement-breakpoint
CREATE FUNCTION workflows.reconcile_schedules() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO workflows.schedule_changes (app) VALUES (COALESCE(NEW.id, OLD.id))
  ON CONFLICT (app) DO UPDATE SET app = EXCLUDED.app;
  PERFORM pg_notify('envoyos_work', 'workflows.schedules');
  PERFORM pg_notify('envoyos_work', 'workflows');
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER reconcile_schedules AFTER INSERT OR DELETE OR UPDATE OF revision, release, status, grants ON core.installations
FOR EACH ROW EXECUTE FUNCTION workflows.reconcile_schedules();
--> statement-breakpoint
-- A run that enters a state a workflows task acts on, or a queued run whose due time moves, changes that task's next
-- due time. Moves into dispatching, running and the terminal states are handled by the worker that made them. Only a
-- host run that becomes deliverable wakes queue delivery.
CREATE FUNCTION workflows.run_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE (new_rows.status <> old_rows.status
        AND new_rows.status NOT IN ('dispatching', 'running', 'cancelled', 'completed', 'failed', 'timed_out'))
      OR (new_rows.due IS DISTINCT FROM old_rows.due AND new_rows.status IN ('queued', 'retrying'))
  ) THEN
    PERFORM pg_notify('envoyos_work', 'workflows');
  END IF;
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.installation_revision IS NULL AND new_rows.status IN ('queued', 'retrying')
      AND (new_rows.status <> old_rows.status OR new_rows.due IS DISTINCT FROM old_rows.due)
  ) THEN
    PERFORM pg_notify('envoyos_work', 'workflows.queue');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_runs AFTER UPDATE ON workflows.runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION workflows.run_changed();
--> statement-breakpoint
-- Installed workers listen on their own installation's key.
CREATE FUNCTION workflows.wake_worker() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'worker:' || NEW.app::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_worker AFTER INSERT OR UPDATE OF status, due ON workflows.runs
FOR EACH ROW WHEN (NEW.installation_revision IS NOT NULL AND NEW.status IN ('waiting_capacity','retrying','completed','failed','cancelled','timed_out'))
EXECUTE FUNCTION workflows.wake_worker();
--> statement-breakpoint
CREATE TRIGGER wake_worker AFTER INSERT OR UPDATE ON workflows.worker_policies
FOR EACH ROW EXECUTE FUNCTION workflows.wake_worker();
--> statement-breakpoint
-- A parked worker claim filters jobs by the installation's grants, so a grant change can release held work.
CREATE FUNCTION workflows.grants_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  woken text;
BEGIN
  FOR woken IN
    SELECT DISTINCT new_rows.id::text FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.grants IS DISTINCT FROM old_rows.grants
  LOOP
    PERFORM pg_notify('envoyos_work', 'worker:' || woken);
  END LOOP;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_worker_grants AFTER UPDATE ON core.installations
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION workflows.grants_changed();
--> statement-breakpoint
CREATE FUNCTION events.wake_subscribers() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  woken text;
BEGIN
  FOR woken IN SELECT DISTINCT subscriber FROM inserted LOOP
    PERFORM pg_notify('envoyos_work', 'events:' || woken);
  END LOOP;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_subscribers AFTER INSERT ON events.deliveries
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION events.wake_subscribers();
--> statement-breakpoint
-- A paused subscriber has no due time and a draining one only waits for claims, so a mode change moves its next pass.
CREATE FUNCTION events.subscriber_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  woken text;
BEGIN
  FOR woken IN
    SELECT DISTINCT new_rows.id FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.mode <> old_rows.mode
  LOOP
    PERFORM pg_notify('envoyos_work', 'events:' || woken);
  END LOOP;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_subscribers AFTER UPDATE ON events.subscribers
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION events.subscriber_changed();
--> statement-breakpoint
-- Automations skip executions of paused rules, so an unpaused rule's due executions need a pass.
CREATE FUNCTION events.rule_resumed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id WHERE old_rows.paused AND NOT new_rows.paused
  ) THEN
    PERFORM pg_notify('envoyos_work', 'automations');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_automations AFTER UPDATE ON events.rules
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION events.rule_resumed();
--> statement-breakpoint
-- An automation step waiting on a provided operation polls with a backoff of up to a minute. When the run it submitted
-- finishes, that step becomes due at once and the scheduler wakes. Due 0 means due at once: the scheduler's clock is
-- the application's, so the trigger never reads its own.
CREATE FUNCTION events.automation_job_finished() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  UPDATE events.automations SET due = 0
  FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
  WHERE new_rows.checkpoint->>'_tag' = 'AutomationProof'
    AND automations.id = (new_rows.checkpoint->>'automation')::uuid
    AND automations.step = (new_rows.checkpoint->>'step')::integer
    AND automations.state = 'waiting'
    AND new_rows.status IN ('completed', 'failed', 'cancelled', 'timed_out')
    AND old_rows.status NOT IN ('completed', 'failed', 'cancelled', 'timed_out');
  IF FOUND THEN
    PERFORM pg_notify('envoyos_work', 'automations');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_automations AFTER UPDATE ON workflows.runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION events.automation_job_finished();
--> statement-breakpoint
-- An agent run waiting for the owner to approve a provided-operation call becomes claimable when that run leaves
-- waiting_approval, so the decision wakes the agent scheduler as an integration approval does.
CREATE FUNCTION agents.call_decided() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    JOIN agents.runs waiting ON waiting.call = new_rows.id
    WHERE old_rows.status = 'waiting_approval' AND new_rows.status <> 'waiting_approval'
  ) THEN
    PERFORM pg_notify('envoyos_work', 'agents');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_agents AFTER UPDATE ON workflows.runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION agents.call_decided();
--> statement-breakpoint
-- Wakes TG_ARGV[0] when the statement inserted at least one row.
CREATE FUNCTION events.wake_inserted() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM inserted) THEN
    PERFORM pg_notify('envoyos_work', TG_ARGV[0]);
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_toolflows_inserted AFTER INSERT ON workflows.tool_runs
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION events.wake_inserted('toolflows');
--> statement-breakpoint
-- The runner rewrites a waiting run on every pass. Only a real change of status or step wakes it, or it would spin.
CREATE FUNCTION workflows.tool_run_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.status <> old_rows.status OR new_rows.step <> old_rows.step
  ) THEN
    PERFORM pg_notify('envoyos_work', 'toolflows');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_toolflows_changed AFTER UPDATE ON workflows.tool_runs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION workflows.tool_run_changed();
--> statement-breakpoint
CREATE FUNCTION workflows.tool_flow_events() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM inserted JOIN workflows.tool_flows f
      ON f.enabled AND f.trigger->>'kind' = 'event' AND f.trigger->>'app' = inserted.app
      AND f.trigger->>'event' = inserted.name
  ) THEN
    PERFORM pg_notify('envoyos_work', 'toolflows');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_toolflows AFTER INSERT ON events.outbox
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION workflows.tool_flow_events();
--> statement-breakpoint
-- Agent runs waiting for approval and tool flow steps wait on an execution to settle.
CREATE FUNCTION integrations.execution_changed() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id WHERE new_rows.state <> old_rows.state) THEN
    PERFORM pg_notify('envoyos_work', 'agents');
    PERFORM pg_notify('envoyos_work', 'toolflows');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_waiters AFTER UPDATE ON integrations.executions
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION integrations.execution_changed();
--> statement-breakpoint
-- A resumed, unblocked or refreshed sync becomes ready sooner than the task planned. The task's own moves out of
-- running are excluded, because it computes its next due time after the pass.
CREATE FUNCTION integrations.sync_ready() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.state = 'ready'
      AND (old_rows.state NOT IN ('ready', 'running') OR (old_rows.state = 'ready' AND new_rows.due < old_rows.due))
  ) THEN
    PERFORM pg_notify('envoyos_work', 'sync');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_sync AFTER UPDATE ON integrations.syncs
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION integrations.sync_ready();
--> statement-breakpoint
CREATE FUNCTION integrations.wake_refresh_waiters() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'connection:' || NEW.id::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_refresh_waiters AFTER UPDATE OF refresh_until ON integrations.connections
FOR EACH ROW WHEN (OLD.refresh_until IS NOT NULL AND NEW.refresh_until IS NULL)
EXECUTE FUNCTION integrations.wake_refresh_waiters();
--> statement-breakpoint
-- Notifications scrub the link and code of a revoked invitation. Their next due time covers only expiry.
CREATE FUNCTION core.invitation_revoked() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id WHERE new_rows.revoked AND NOT old_rows.revoked
  ) THEN
    PERFORM pg_notify('envoyos_work', 'notifications');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_notifications AFTER UPDATE ON core.invitations
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION core.invitation_revoked();
--> statement-breakpoint
CREATE FUNCTION storage.move_requested() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM old_rows JOIN new_rows ON new_rows.id = old_rows.id
    WHERE new_rows.state = 'moving' AND (old_rows.state <> 'moving' OR new_rows.revision <> old_rows.revision)
  ) THEN
    PERFORM pg_notify('envoyos_work', 'storage.move');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_move AFTER UPDATE ON storage.placement
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION storage.move_requested();
--> statement-breakpoint
-- A document needs publishing when its delivery mark is cleared or it is withdrawn. The publisher's own marks never
-- match, so it does not wake itself.
CREATE FUNCTION search.publish_inserted() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM inserted WHERE delivered_to IS NULL) THEN
    PERFORM pg_notify('envoyos_work', 'search.publish');
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_publish_inserted AFTER INSERT ON search.documents
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION search.publish_inserted();
--> statement-breakpoint
CREATE FUNCTION search.publish_changed() RETURNS trigger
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
--> statement-breakpoint
CREATE TRIGGER wake_publish_changed AFTER UPDATE ON search.documents
REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION search.publish_changed();
--> statement-breakpoint

-- Access changes reach installed apps and live streams on the same `envoyos_work` channel, so Core opens no other
-- LISTEN connection. PostgreSQL folds identical notifications inside one transaction, so a bulk change sends one
-- message per installation.
CREATE FUNCTION core.notify_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || COALESCE(NEW.id, OLD.id)::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER UPDATE OF revision, status, grants, release, healthy, restoring, credential OR DELETE
ON core.installations FOR EACH ROW EXECUTE FUNCTION core.notify_access();
--> statement-breakpoint
CREATE FUNCTION core.notify_grant_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || COALESCE(NEW.installation, OLD.installation)::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER INSERT OR UPDATE OR DELETE ON core.workspace_grants
FOR EACH ROW EXECUTE FUNCTION core.notify_grant_access();
--> statement-breakpoint
-- Installed-app sessions use the key 'installed:<installation>:<revision>'. Other keys name Core surfaces. The trigger
-- also fires when a session family's delete cascades here.
CREATE FUNCTION core.notify_app_session_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || split_part(OLD.app, ':', 2));
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER DELETE ON core.app_sessions
FOR EACH ROW WHEN (OLD.app LIKE 'installed:%') EXECUTE FUNCTION core.notify_app_session_access();
--> statement-breakpoint
CREATE FUNCTION core.notify_guest_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'access:' || installation::text)
  FROM core.workspace_grants WHERE guest = NEW.id;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_access AFTER UPDATE OF disabled ON core.guests
FOR EACH ROW WHEN (OLD.disabled IS DISTINCT FROM NEW.disabled) EXECUTE FUNCTION core.notify_guest_access();
--> statement-breakpoint
-- Live streams check every session again on this hint, so the payload names no session.
CREATE FUNCTION core.notify_session() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'session');
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_session AFTER DELETE ON core.session_families
FOR EACH ROW EXECUTE FUNCTION core.notify_session();
--> statement-breakpoint
-- An installation's watch learns when one of its devices' tokens stops working, through revocation, rotation or
-- account recovery. The payload is 'device:<installation>:<device>'.
CREATE FUNCTION core.notify_device_revoked() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', 'device:' || OLD.installation::text || ':' || OLD.id::text);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER notify_device_revoked AFTER UPDATE OF token_digest, revoked ON core.devices
FOR EACH ROW WHEN (
  OLD.installation IS NOT NULL AND OLD.token_digest IS NOT NULL AND
  (NEW.token_digest IS DISTINCT FROM OLD.token_digest OR (NEW.revoked AND NOT OLD.revoked))
) EXECUTE FUNCTION core.notify_device_revoked();
--> statement-breakpoint

-- Storage quota counters. Counted bytes are objects with deleted_at IS NULL and native objects whose write finished
-- (state live or deleting). An object or native row never changes its app or owner.
CREATE FUNCTION storage.add_usage(scope_app text, scope_owner uuid, delta bigint) RETURNS void LANGUAGE sql AS $$
  INSERT INTO storage.quotas AS q (app, owner, stored_bytes) VALUES (scope_app, scope_owner, delta)
  ON CONFLICT (app, owner) DO UPDATE SET stored_bytes = q.stored_bytes + excluded.stored_bytes
$$;
--> statement-breakpoint
CREATE FUNCTION storage.track_object_usage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  delta bigint := 0;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF OLD.deleted_at IS NULL THEN delta := delta - OLD.bytes; END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.deleted_at IS NULL THEN delta := delta + NEW.bytes; END IF;
  END IF;
  IF delta <> 0 THEN
    IF TG_OP = 'DELETE' THEN
      PERFORM storage.add_usage(OLD.app, OLD.owner, delta);
    ELSE
      PERFORM storage.add_usage(NEW.app, NEW.owner, delta);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER track_usage AFTER INSERT OR DELETE OR UPDATE OF deleted_at, bytes ON storage.objects
FOR EACH ROW EXECUTE FUNCTION storage.track_object_usage();
--> statement-breakpoint
CREATE FUNCTION storage.track_native_usage() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  delta bigint := 0;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF OLD.state <> 'pending' THEN delta := delta - OLD.bytes; END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.state <> 'pending' THEN delta := delta + NEW.bytes; END IF;
  END IF;
  IF delta <> 0 THEN
    IF TG_OP = 'DELETE' THEN
      PERFORM storage.add_usage(OLD.app, OLD.owner, delta);
    ELSE
      PERFORM storage.add_usage(NEW.app, NEW.owner, delta);
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER track_usage AFTER INSERT OR DELETE OR UPDATE OF bytes, state ON storage.native_objects
FOR EACH ROW EXECUTE FUNCTION storage.track_native_usage();
--> statement-breakpoint

-- Nothing publishes about a deleted record, so its revision counter in events.revisions goes with it, including files
-- removed by the source_id cascade. The file trigger's name sorts after object_events, so it runs after the delete
-- event. Approvals are read before a run's delete cascades to them, so the workflow trigger runs per row before it.
CREATE FUNCTION storage.purge_revisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM events.revisions WHERE app = OLD.app AND resource = 'file' AND resource_id = OLD.id::text;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER revisions_purge AFTER DELETE ON storage.objects
FOR EACH ROW EXECUTE FUNCTION storage.purge_revisions();
--> statement-breakpoint
CREATE FUNCTION workflows.purge_revisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM events.revisions WHERE app = OLD.app AND (
    (resource IN ('run', 'report') AND resource_id = OLD.id::text)
    OR (resource = 'approval' AND resource_id IN (SELECT id::text FROM workflows.approvals WHERE run = OLD.id))
  );
  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER revisions_purge BEFORE DELETE ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION workflows.purge_revisions();
--> statement-breakpoint
CREATE FUNCTION agents.purge_revisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM events.revisions r USING gone WHERE r.app = gone.app AND r.resource = 'agent'
    AND r.resource_id = gone.id::text;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER revisions_purge AFTER DELETE ON agents.runs
REFERENCING OLD TABLE AS gone FOR EACH STATEMENT EXECUTE FUNCTION agents.purge_revisions();
--> statement-breakpoint

-- The runtime cannot delete audit rows. These functions, owned by the migrator, prune them. core.prune_audit refuses
-- any cut inside 365 days. Every refused anonymous request writes a deny row, so those grow with hostile traffic:
-- core.prune_anonymous_denies prunes only them and never cuts inside 30 days by the database's clock.
CREATE FUNCTION core.prune_audit(p_before bigint, p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  floor_before bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint - 365::bigint * 86400000;
  removed integer := 0;
  batch integer;
BEGIN
  IF p_before > floor_before THEN
    RAISE EXCEPTION 'audit records are kept for at least 365 days' USING ERRCODE = 'check_violation';
  END IF;
  IF p_limit NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'invalid batch size' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  DELETE FROM core.identity_audit WHERE id IN
    (SELECT id FROM core.identity_audit WHERE at < p_before ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS batch = ROW_COUNT; removed := removed + batch;
  DELETE FROM core.installation_history WHERE id IN
    (SELECT id FROM core.installation_history WHERE at < p_before ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS batch = ROW_COUNT; removed := removed + batch;
  DELETE FROM events.audit WHERE id IN
    (SELECT id FROM events.audit WHERE at < p_before ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS batch = ROW_COUNT; removed := removed + batch;
  RETURN removed;
END
$$;
--> statement-breakpoint
CREATE FUNCTION core.prune_anonymous_denies(p_before bigint, p_limit integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
  floor_before bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint - 30::bigint * 86400000;
  removed integer := 0;
BEGIN
  IF p_limit NOT BETWEEN 1 AND 5000 THEN
    RAISE EXCEPTION 'invalid batch size' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  DELETE FROM core.identity_audit WHERE id IN
    (SELECT id FROM core.identity_audit
     WHERE actor = 'anonymous' AND decision = 'deny' AND at < least(p_before, floor_before)
     ORDER BY at LIMIT p_limit);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END
$$;
--> statement-breakpoint

-- Drizzle does not manage grants. The runtime gets only what its queries need, and apps/server/test/fixtures/Grants.ts
-- lists the same privileges for Records.test.ts. Audit tables are append-only. A cascade runs as the table owner, so a
-- child only a cascade deletes needs no DELETE. Purging an app deletes the rows it left, and retention locks rows
-- before pruning them, which needs UPDATE on one column: events are append-only facts, so the outbox grants UPDATE on
-- its id alone.
GRANT USAGE ON SCHEMA agents, ai, core, events, integrations, knowledge, library, mcp, notifications, recovery, search, storage, webhooks, workflows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON agents.controls TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON agents.definitions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON agents.pending_events TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON agents.runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON agents.steps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON ai.connections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ai.limits TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai.profiles TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ai.requests TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ai.usage_days TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.app_links TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.app_sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.authorization_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.blocked_capabilities TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.credentials TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.devices TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.guests TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.idempotency TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.identity_audit TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON core.installation_history TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.installation_operations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.installations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.intents TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.invitations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.owner TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.passkey_challenges TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.passkeys TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON core.recovery_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.retention_runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.security_limits TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.session_families TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.setting_overrides TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.setting_revisions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.share_sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.share_uploads TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON core.shares TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON core.workspace_grants TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (error, outcome) ON events.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON events.audit TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON events.automations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON events.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.enabled_apps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (id) ON events.outbox TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON events.publications TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON events.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON events.revisions TO runtime;
--> statement-breakpoint
GRANT SELECT ON events.routes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON events.rules TO runtime;
--> statement-breakpoint
GRANT SELECT, UPDATE ON events.subscribers TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON integrations.api_clients TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON integrations.authorizations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.bindings TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.call_windows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.connections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.executions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.grants TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.setups TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON integrations.syncs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.targets TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON integrations.tool_packages TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON knowledge.evaluations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge.indexes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON library.instructions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON library.memories TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.clients TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON mcp.grants TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (state) ON mcp.invocations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.programs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.refresh_tokens TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.requests TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON mcp.sessions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.challenges TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifications.channels TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notifications.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.inbox TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.occurrences TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.preferences TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (finished, outcome, status) ON notifications.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_codes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_interactions TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_links TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON notifications.telegram_updates TO runtime;
--> statement-breakpoint
GRANT SELECT ON recovery.isolation TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON search.delivery_lease TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.documents TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.embedding_queue TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.embeddings TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.generations TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON search.links TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON search.models TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON search.rebuilds TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.blobs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.collections TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.handoffs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.moves TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.native_objects TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO runtime;
--> statement-breakpoint
GRANT SELECT, UPDATE ON storage.placement TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.processing_jobs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.quotas TO runtime;
--> statement-breakpoint
GRANT SELECT ON storage.recovery_pins TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.uploads TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (elapsed, outcome, reason, status) ON webhooks.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.deliveries TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.endpoints TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON webhooks.receipts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.approvals TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.attempts TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON workflows.history TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.machines TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.occurrences TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.reports TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.schedule_changes TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.schedules TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.steps TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_flows TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON workflows.tool_runs TO runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON workflows.worker_policies TO runtime;
--> statement-breakpoint
-- Trigger functions run as the invoker and keep PostgreSQL's default EXECUTE for PUBLIC. The pruning functions are
-- SECURITY DEFINER, so only the runtime may call them.
REVOKE ALL ON FUNCTION core.prune_audit(bigint, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION core.prune_audit(bigint, integer) TO runtime;
--> statement-breakpoint
REVOKE ALL ON FUNCTION core.prune_anonymous_denies(bigint, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION core.prune_anonymous_denies(bigint, integer) TO runtime;
