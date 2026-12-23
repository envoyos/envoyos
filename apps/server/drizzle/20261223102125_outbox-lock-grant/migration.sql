-- Hand-written: drizzle-kit does not manage grants. Events are append-only facts. The runtime never updates them and
-- only locks them, in replay and pruning, and a row lock needs UPDATE on one column.
REVOKE UPDATE ON events.outbox FROM runtime;
--> statement-breakpoint
GRANT UPDATE (id) ON events.outbox TO runtime;
