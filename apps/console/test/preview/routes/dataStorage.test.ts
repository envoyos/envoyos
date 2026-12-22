// @vitest-environment happy-dom
/** Preview route check for the database, storage and uploads pages of Data. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Data", { only: ["database", "storage", "uploads"] })
