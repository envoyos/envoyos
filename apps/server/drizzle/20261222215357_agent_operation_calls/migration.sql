ALTER TABLE "agents"."runs" ADD COLUMN "call" uuid;--> statement-breakpoint
CREATE INDEX "agent_runs_call" ON "agents"."runs" ("call");--> statement-breakpoint
ALTER TABLE "agents"."runs" ADD CONSTRAINT "runs_call_runs_id_fkey" FOREIGN KEY ("call") REFERENCES "workflows"."runs"("id") ON DELETE SET NULL;--> statement-breakpoint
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
