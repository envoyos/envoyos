// @vitest-environment happy-dom
/** Preview route check for the traces pages of Observability. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Observability", { only: ["traces"] })
