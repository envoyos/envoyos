-- Hand-written: wake keys live in trigger functions. Six workflow tasks shared the `workflows` key, so every run insert,
-- schedule edit and status change woke all six. Queue delivery now listens on `workflows.queue` and schedule ticks on
-- `workflows.schedules`. Recovery, sweep and machine expiry keep `workflows`, because any run change can move their
-- next due time. Installation changes wake both schedules and recovery.
DROP TRIGGER wake_scheduler ON workflows.runs;
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows');
--> statement-breakpoint
CREATE TRIGGER wake_queue AFTER INSERT ON workflows.runs
FOR EACH ROW WHEN (NEW.installation_revision IS NULL) EXECUTE FUNCTION events.wake_scheduler('workflows.queue');
--> statement-breakpoint
DROP TRIGGER wake_scheduler ON workflows.schedules;
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT OR UPDATE OF revision ON workflows.schedules
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows.schedules');
--> statement-breakpoint
CREATE OR REPLACE FUNCTION workflows.reconcile_schedules() RETURNS trigger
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
-- A run that enters a state a workflows task acts on, or a queued run whose due time moves, changes that task's next
-- due time. Moves into dispatching, running and the terminal states are handled by the worker that made them. Only a
-- host run that becomes deliverable wakes queue delivery.
CREATE OR REPLACE FUNCTION workflows.run_changed() RETURNS trigger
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
