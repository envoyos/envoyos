-- Hand-written: drizzle-kit does not manage functions or triggers. A workflow run, its approvals and report, and an
-- agent run each keep a revision counter in events.revisions. Nothing publishes about them once they are deleted, so
-- the counters go with them, as storage.purge_revisions does for files. Approvals are read before the run's delete
-- cascades to them, so the workflow trigger runs per row before the delete.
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
