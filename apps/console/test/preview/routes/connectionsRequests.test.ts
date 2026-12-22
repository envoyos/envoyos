// @vitest-environment happy-dom
/** Preview route check for the Connections pages other than accounts and bindings. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Connections", { except: ["accounts", "bindings"] })
