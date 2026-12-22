// @vitest-environment happy-dom
/** Preview route check for the Automations pages other than automations, workflows, runs and queues. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Automations", { except: ["automations", "workflows", "runs", "queues"] })
