// @vitest-environment happy-dom
/** Preview route check for the automations and workflows pages of Automations. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Automations", { only: ["automations", "workflows"] })
