CREATE SCHEMA "events";
--> statement-breakpoint
CREATE TABLE "events"."attempts" (
	"event" uuid,
	"subscriber" text,
	"generation" integer,
	"started" bigint NOT NULL,
	"outcome" text NOT NULL,
	"error" text,
	CONSTRAINT "attempts_pkey" PRIMARY KEY("event","subscriber","generation")
);
--> statement-breakpoint
CREATE TABLE "events"."audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"event" uuid,
	"subscriber" text NOT NULL,
	"actor" uuid NOT NULL,
	"reason" text NOT NULL,
	"action" text NOT NULL,
	"at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."deliveries" (
	"event" uuid,
	"subscriber" text,
	"state" text DEFAULT 'pending' NOT NULL,
	"generation" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"due" bigint NOT NULL,
	"error" text,
	CONSTRAINT "deliveries_pkey" PRIMARY KEY("event","subscriber")
);
--> statement-breakpoint
CREATE TABLE "events"."outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"app" text NOT NULL,
	"resource" text NOT NULL,
	"resource_id" text NOT NULL,
	"name" text NOT NULL,
	"version" integer NOT NULL,
	"revision" bigint NOT NULL,
	"occurred" bigint NOT NULL,
	"trace" text NOT NULL,
	"correlation" uuid NOT NULL,
	"causation" uuid,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events"."receipts" (
	"event" uuid,
	"subscriber" text,
	"completed" bigint NOT NULL,
	CONSTRAINT "receipts_pkey" PRIMARY KEY("event","subscriber")
);
--> statement-breakpoint
CREATE TABLE "events"."revisions" (
	"app" text,
	"resource" text,
	"resource_id" text,
	"revision" bigint NOT NULL,
	CONSTRAINT "revisions_pkey" PRIMARY KEY("app","resource","resource_id")
);
--> statement-breakpoint
CREATE TABLE "events"."subscribers" (
	"id" text PRIMARY KEY,
	"mode" text DEFAULT 'active' NOT NULL,
	"capacity" integer NOT NULL,
	"retries" integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX "delivery_due" ON "events"."deliveries" ("subscriber","state","due");--> statement-breakpoint
CREATE INDEX "event_resource" ON "events"."outbox" ("app","resource","resource_id","revision");--> statement-breakpoint
CREATE INDEX "event_page" ON "events"."outbox" ("occurred","id");--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."attempts" ADD CONSTRAINT "attempts_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."deliveries" ADD CONSTRAINT "deliveries_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");--> statement-breakpoint
ALTER TABLE "events"."receipts" ADD CONSTRAINT "receipts_event_outbox_id_fkey" FOREIGN KEY ("event") REFERENCES "events"."outbox"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "events"."receipts" ADD CONSTRAINT "receipts_subscriber_subscribers_id_fkey" FOREIGN KEY ("subscriber") REFERENCES "events"."subscribers"("id");
--> statement-breakpoint
GRANT USAGE ON SCHEMA events TO envoyos_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA events TO envoyos_runtime;
--> statement-breakpoint
INSERT INTO events.subscribers (id,capacity,retries) VALUES ('live',16,3),('search',4,5),('search.rebuild',2,3);
--> statement-breakpoint
CREATE FUNCTION events.publish(p_app text, p_name text, p_resource text, p_id text, p_revision bigint,
  p_trace text DEFAULT NULL, p_correlation uuid DEFAULT NULL, p_causation uuid DEFAULT NULL,
  p_version integer DEFAULT 1, p_subscribers jsonb DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  event_id uuid := gen_random_uuid();
  instant bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  next_revision bigint;
BEGIN
  INSERT INTO events.revisions AS current (app,resource,resource_id,revision)
    VALUES (p_app,p_resource,p_id,coalesce(p_revision,1))
    ON CONFLICT (app,resource,resource_id) DO UPDATE SET revision =
      greatest(current.revision + 1, excluded.revision)
    RETURNING revision INTO next_revision;
  INSERT INTO events.outbox (id,app,name,resource,resource_id,revision,version,occurred,trace,correlation,causation,payload)
    VALUES (event_id,p_app,p_name,p_resource,p_id,next_revision,p_version,instant,
      coalesce(p_trace,nullif(current_setting('envoyos.trace',true),''),replace(event_id::text,'-','')),
      coalesce(p_correlation,event_id),p_causation,jsonb_build_object('id',p_id));
  IF p_subscribers IS NULL THEN
    p_subscribers := CASE WHEN p_resource IN ('item','demo','file','public-file','report')
      THEN '["live","search"]'::jsonb ELSE '["live"]'::jsonb END;
  END IF;
  INSERT INTO events.deliveries(event,subscriber,due)
    SELECT event_id, value, instant FROM jsonb_array_elements_text(p_subscribers);
  RETURN event_id;
END;
$$;
--> statement-breakpoint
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
      PERFORM events.publish(NEW.app, 'demo.resource.deleted', 'demo', item.id::text, 2)
        FROM core.demo_items item WHERE item."grant" = NEW.id ORDER BY item.id;
    END IF;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER invitation_events AFTER INSERT OR UPDATE ON core.invitations
FOR EACH ROW EXECUTE FUNCTION events.invitation_changed();
--> statement-breakpoint
CREATE FUNCTION events.demo_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invitation uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD."grant" ELSE NEW."grant" END;
  application text;
BEGIN
  SELECT app INTO STRICT application FROM core.invitations WHERE id = invitation;
  IF TG_OP = 'DELETE' THEN
    PERFORM events.publish(application, 'demo.resource.deleted', 'demo', OLD.id::text, 2);
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(application, 'demo.resource.created', 'demo', NEW.id::text, NULL);
  ELSIF NEW.message IS DISTINCT FROM OLD.message THEN
    PERFORM events.publish(application, 'demo.resource.updated', 'demo', NEW.id::text, 2);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER demo_events AFTER INSERT OR UPDATE OR DELETE ON core.demo_items
FOR EACH ROW EXECUTE FUNCTION events.demo_changed();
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
CREATE FUNCTION events.object_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.deleted_at IS NULL THEN
      PERFORM events.publish(OLD.app, 'storage.object.deleted', 'file', OLD.id::text, OLD.created_at + 1);
    END IF;
  ELSIF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    PERFORM events.publish(NEW.app, 'storage.object.deleted', 'file', NEW.id::text, greatest(NEW.created_at + 1, NEW.deleted_at));
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM events.publish(NEW.app, 'storage.object.created', 'file', NEW.id::text, greatest(1, NEW.created_at));
  ELSIF NEW IS DISTINCT FROM OLD THEN
    PERFORM events.publish(NEW.app, 'storage.object.updated', 'file', NEW.id::text, NEW.created_at + 1);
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
