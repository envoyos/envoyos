import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: ["./core/database/src/schema/Idempotency.ts"],
  out: "./apps/server/drizzle"
})
