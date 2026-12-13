import { origins } from "@envoyos/react/Branding"

const local = location.hostname === "localhost"
const hosts = origins("app")
const consoleOrigin = local ? "http://localhost:4004" : hosts.console
const appQuery = local ? "?preview=workspace&app=tide" : "?app=tide"

export { appName } from "../identity.ts"
export const apiOrigin = local ? location.origin : hosts.api
export const accountUrl = local ? "http://localhost:4001/auth?preview" : hosts.account
export const setupUrl = consoleOrigin + "/ai-access" + appQuery
export const budgetsUrl = consoleOrigin + "/budgets" + appQuery
export const mcpUrl = consoleOrigin + "/mcp" + (local ? "?preview=workspace" : "")
export const loginUrl = local ? "/?preview" : apiOrigin + "/tide/login"
