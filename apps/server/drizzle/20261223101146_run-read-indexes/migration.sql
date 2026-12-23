CREATE INDEX "approvals_open" ON "workflows"."approvals" ("approver","expires") WHERE "decision" IS NULL;--> statement-breakpoint
CREATE INDEX "runs_recent" ON "workflows"."runs" ("updated","id");--> statement-breakpoint
CREATE INDEX "runs_event_proof" ON "workflows"."runs" ("app","status") WHERE "checkpoint"->>'_tag' = 'EventProof';