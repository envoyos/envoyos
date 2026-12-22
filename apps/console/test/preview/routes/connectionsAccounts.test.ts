// @vitest-environment happy-dom
/** Preview route check for the accounts and bindings pages of Connections. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Connections", { only: ["accounts", "bindings"] })
