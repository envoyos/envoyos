import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: [
    "./core/database/src/schema/Idempotency.ts",
    "./core/identity/src/**/Schema.ts",
    "./core/sharing/src/Schema.ts",
    "./core/storage/src/**/Schema.ts"
  ],
  out: "./apps/server/drizzle"
})
