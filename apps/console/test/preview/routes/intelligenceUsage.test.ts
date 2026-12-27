// @vitest-environment happy-dom
/** Preview route check for the usage, models, providers and budgets pages of AI. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("AI", { only: ["usage", "models", "providers", "budgets"] })
