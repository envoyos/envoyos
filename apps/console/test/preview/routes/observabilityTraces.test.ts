// @vitest-environment happy-dom
/** Preview route check for the traces pages of Monitoring. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Monitoring", { only: ["traces"] })
