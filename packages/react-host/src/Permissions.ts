/**
 * What an app may do, in the owner's words. The manifest names each permission by its operation, such as
 * `storage.objects.read`; people read these labels, and the names stay in the details.
 * @stability unstable
 * @since 0.0.1
 */

type Words = readonly [label: string, area: string]

const use = { files: "files", search: "search", accounts: "accounts", ai: "AI", notify: "notifications" } as const

const words: Readonly<Record<string, Words>> = {
  "storage.objects.read": ["Read its files", use.files],
  "storage.objects.list": ["Read its files", use.files],
  "storage.objects.write": ["Save files", use.files],
  "storage.objects.reserve": ["Save files", use.files],
  "storage.objects.publish": ["Save files", use.files],
  "storage.objects.adopt": ["Take files other apps send it", use.files],
  "storage.objects.delete": ["Delete its files", use.files],
  "storage.objects.share": ["Share files", use.files],
  "storage.objects.handoff": ["Share files", use.files],
  "search.documents.write": ["Show its content in search", use.search],
  "search.index": ["Show its content in search", use.search],
  "search.query": ["Search other apps", use.search],
  "connections.list": ["Use accounts you link to it", use.accounts],
  "connections.execute": ["Use accounts you link to it", use.accounts],
  "intelligence.use": ["Use AI, within your budget", use.ai],
  "agents.run": ["Run AI agents", use.ai],
  "notifications.send": ["Send you notifications", use.notify],
  "notifications.preferences": ["Read your notification settings", use.notify],
  "apps.call": ["Use other apps", "other apps"],
  "links.read": ["See which apps it is linked to", "other apps"],
  "references.resolve": ["Show titles from other apps", "other apps"],
  "events.publish": ["Tell other apps what changed", "other apps"],
  "events.subscribe": ["Hear what changed in other apps", "other apps"],
  "events.read": ["Hear what changed in other apps", "other apps"],
  "jobs.run": ["Work in the background", "background jobs"],
  "telegram.commands": ["Answer you in Telegram", "Telegram"],
  "devices.pair": ["Pair your machines", "machines"],
  "mcp.prompts": ["Offer prompts to AI clients", "AI clients"],
  "mcp.resources": ["Offer content to AI clients", "AI clients"],
  "mcp.skills": ["Offer skills to AI clients", "AI clients"]
}

// A permission this list does not know yet still reads as words.
const spelled = (name: string) => {
  const text = name.replaceAll(/[._-]+/g, " ")

  return text.charAt(0).toUpperCase() + text.slice(1)
}

const sentenceList = new Intl.ListFormat("en", { type: "conjunction" })

/**
 * One permission as the owner reads it. Operations that read the same to the owner share one entry.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Permission {
  readonly label: string
  readonly names: ReadonlyArray<string>
}

/**
 * The label of one operation, such as "Send you notifications".
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const permissionLabel = (name: string) => words[name]?.[0] ?? spelled(name)

/**
 * `names` as the owner reads them, in order. Linking an account takes two operations and is one choice.
 *
 * ```ts
 * import { permissionsOf } from "@envoyos/react-host/Permissions"
 *
 * permissionsOf(["connections.list", "connections.execute"])
 * // [{ label: "Use accounts you link to it", names: ["connections.list", "connections.execute"] }]
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function permissionsOf(names: ReadonlyArray<string>): ReadonlyArray<Permission> {
  const groups = new Map<string, ReadonlyArray<string>>()
  for (const name of new Set(names)) {
    const label = permissionLabel(name)
    groups.set(label, [...groups.get(label) ?? [], name])
  }

  return [...groups].map(([label, names]) => ({ label, names }))
}

/**
 * One line that sums up `names`, such as "Can use files, search and AI." An app that asks for nothing has none.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function permissionSummary(names: ReadonlyArray<string>) {
  const areas = [...new Set(names.map((name) => words[name]?.[1] ?? spelled(name).toLowerCase()))]

  return areas.length ? "Can use " + sentenceList.format(areas) + "." : ""
}
