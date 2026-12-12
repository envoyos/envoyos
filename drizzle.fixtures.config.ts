import { defineConfig } from "drizzle-kit"

export default defineConfig({
  dialect: "postgresql",
  schema: ["./apps/server/src/modules/fixtures/Schema.ts"],
  out: "./apps/server/drizzle-fixtures"
})
