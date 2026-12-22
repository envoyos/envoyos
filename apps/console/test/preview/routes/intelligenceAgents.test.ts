// @vitest-environment happy-dom
/** Preview route check for the agents and agent runs pages of Intelligence. */
import { checkSection } from "../../fixtures/PreviewRoutes.ts"

checkSection("Intelligence", { only: ["agents", "agent-runs"] })
