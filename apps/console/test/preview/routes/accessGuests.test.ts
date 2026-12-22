// @vitest-environment happy-dom
/** Preview route check for the Access pages other than devices and credentials. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Access", { except: ["devices", "credentials"] })
