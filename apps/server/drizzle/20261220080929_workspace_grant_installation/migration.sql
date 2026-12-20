-- core/identity cannot import core/applications, which depends on identity, so Drizzle cannot declare this key.
-- Purging an installation removes its guest workspace grants, and their app sessions through the app_sessions cascade.
ALTER TABLE "core"."workspace_grants" ADD CONSTRAINT "workspace_grants_installation_installations_id_fkey" FOREIGN KEY ("installation") REFERENCES "core"."installations"("id") ON DELETE CASCADE;
