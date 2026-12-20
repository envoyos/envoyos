CREATE INDEX "connections_oauth_client" ON "integrations"."connections" ("oauth_client");--> statement-breakpoint
CREATE INDEX "setups_app" ON "integrations"."setups" ("app");--> statement-breakpoint
CREATE INDEX "syncs_input" ON "integrations"."syncs" ("input");--> statement-breakpoint
CREATE INDEX "syncs_cursor" ON "integrations"."syncs" ("cursor");--> statement-breakpoint
CREATE INDEX "syncs_result" ON "integrations"."syncs" ("result");--> statement-breakpoint
CREATE INDEX "deliveries_batch" ON "notifications"."deliveries" ("batch");--> statement-breakpoint
CREATE INDEX "telegram_interactions_app" ON "notifications"."telegram_interactions" ("app");--> statement-breakpoint
CREATE INDEX "receipts_channel" ON "notifications"."receipts" ("channel");--> statement-breakpoint
CREATE INDEX "grants_binding" ON "mcp"."grants" ("binding");--> statement-breakpoint
CREATE INDEX "invocations_binding" ON "mcp"."invocations" ("binding");