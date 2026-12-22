// @vitest-environment happy-dom
/** Preview route check for the Applications pages other than applications. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Applications", { except: ["applications"] })
