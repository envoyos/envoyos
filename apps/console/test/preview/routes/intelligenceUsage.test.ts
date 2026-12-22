// @vitest-environment happy-dom
/** Preview route check for the usage, models, providers and budgets pages of Intelligence. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Intelligence", { only: ["usage", "models", "providers", "budgets"] })
