import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "./modules/tide/server/src/platform/db/TideSchema.ts",
    "./modules/tide/server/src/modules/**/tables.ts",
    "./core/database/src/schema/Idempotency.ts",
    "./core/database/src/schema/Workloads.ts",
    "./core/identity/src/**/Schema.ts",
    "./core/sharing/src/Schema.ts",
    "./core/settings/src/Schema.ts",
    "./core/search/src/Schema.ts",
    "./core/events/src/**/Schema.ts",
    "./core/integrations/src/**/Schema.ts",
    "./core/notifications/src/**/Schema.ts",
    "./core/ai/src/**/Schema.ts",
    "./core/agents/src/**/Schema.ts",
    "./core/recovery/src/**/Schema.ts",
    "./core/telemetry/src/**/Schema.ts",
    "./core/mcp/src/**/Schema.ts",
    "./core/workflows/src/**/Schema.ts",
    "./apps/server/src/platform/ratelimit/Schema.ts",
    "./core/storage/src/**/Schema.ts"
  ],
  out: "./apps/server/drizzle"
})
