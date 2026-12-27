// @vitest-environment happy-dom
/** Preview route check for the AI pages that the usage and agents files leave out. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("AI", { except: ["usage", "models", "providers", "agents", "agent-runs", "budgets"] })
