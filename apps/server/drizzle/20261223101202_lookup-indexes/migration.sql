CREATE INDEX "session_families_expiry" ON "core"."session_families" ("expires_at");--> statement-breakpoint
CREATE INDEX "session_families_subject" ON "core"."session_families" ("kind","subject");--> statement-breakpoint
CREATE INDEX "agent_event" ON "agents"."definitions" ("app",("policy"->>'event')) WHERE "active";