// @vitest-environment happy-dom
/** Preview route check for the Observability pages other than traces. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Observability", { except: ["traces"] })
