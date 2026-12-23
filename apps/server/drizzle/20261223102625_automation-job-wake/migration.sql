-- Hand-written: drizzle-kit does not manage functions or triggers. An automation step waiting on a provided
-- operation polls with a backoff of up to a minute. When the run it submitted finishes, that step becomes due at once
-- and the automations scheduler wakes, as agents.call_decided does for agents. Due 0 means due at once: the
-- scheduler's clock is the application's, so the trigger never reads its own.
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
