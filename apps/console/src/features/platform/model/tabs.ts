/**
 * The tabs of one app and their addresses. Each tab is its own route under `/applications/$appId`.
 * @stability unstable
 * @since 0.0.1
 */
import type { Href } from "../../../lib/listing.ts"

/**
 * Every tab, in order: its label and the last part of its path.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const applicationTabs = [
  ["Overview", ""],
  ["Settings", "settings"],
  ["AI", "intelligence"],
  ["Other apps", "connections"],
  ["History", "deployments"]
] as const

/**
 * The link to one tab of an app, keeping the shell's query string.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function applicationTab(href: Href, app: string, tab: typeof applicationTabs[number][1]) {
  const [path = "", query] = href("applications", app).split("?")

  return path + (tab ? "/" + tab : "") + (query ? "?" + query : "")
}
