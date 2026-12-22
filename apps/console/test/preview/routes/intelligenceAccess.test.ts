// @vitest-environment happy-dom
/** Preview route check for the Intelligence pages that the usage and agents files leave out. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Intelligence", { except: ["usage", "models", "providers", "agents", "agent-runs", "budgets"] })
