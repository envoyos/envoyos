// @vitest-environment happy-dom
/** Preview route check for the devices and credentials pages of Access. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Access", { only: ["devices", "credentials"] })
