// @vitest-environment happy-dom
/** Preview route check for the Monitoring pages other than traces. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Monitoring", { except: ["traces"] })
