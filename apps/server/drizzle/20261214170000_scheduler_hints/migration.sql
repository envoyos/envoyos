-- Hints contain no row values. PostgreSQL coalesces identical hints within a transaction.
CREATE FUNCTION events.wake_scheduler() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  PERFORM pg_notify('envoyos_work', TG_ARGV[0]);
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON events.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('events');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON events.automations
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('automations');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON workflows.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON workflows.schedules
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('workflows');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON agents.runs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('agents');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON notifications.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('notifications');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON webhooks.deliveries
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('webhooks');
--> statement-breakpoint
CREATE TRIGGER wake_scheduler AFTER INSERT ON integrations.syncs
FOR EACH ROW EXECUTE FUNCTION events.wake_scheduler('sync');
