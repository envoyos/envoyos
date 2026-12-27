// @vitest-environment happy-dom
/** Preview route check for the agents and agent runs pages of AI. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("AI", { only: ["agents", "agent-runs"] })
