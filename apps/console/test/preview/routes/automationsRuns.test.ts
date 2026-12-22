// @vitest-environment happy-dom
/** Preview route check for the runs and queues pages of Automations. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Automations", { only: ["runs", "queues"] })
