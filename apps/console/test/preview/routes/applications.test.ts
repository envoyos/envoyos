// @vitest-environment happy-dom
/** Preview route check for the applications pages of Applications. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Applications", { only: ["applications"] })
