-- Hand-written: drizzle-kit does not manage grants. Retention now prunes expired MCP clients and deleted schedules, so
-- the runtime needs DELETE on both.
GRANT DELETE ON mcp.clients, workflows.schedules TO runtime;
