// @vitest-environment happy-dom
/** Preview route check for the Data pages other than database, storage and uploads. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Data", { except: ["database", "storage", "uploads"] })
