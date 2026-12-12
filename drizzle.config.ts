import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "./core/database/src/schema/Idempotency.ts",
    "./core/identity/src/**/Schema.ts",
    "./core/sharing/src/Schema.ts",
    "./core/settings/src/Schema.ts",
    "./core/search/src/Schema.ts",
    "./core/events/src/**/Schema.ts",
    "./core/integrations/src/**/Schema.ts",
    "./core/notifications/src/**/Schema.ts",
    "./core/workflows/src/**/Schema.ts",
    "./apps/server/src/platform/ratelimit/Schema.ts",
    "./core/storage/src/**/Schema.ts"
  ],
  out: "./apps/server/drizzle"
})
