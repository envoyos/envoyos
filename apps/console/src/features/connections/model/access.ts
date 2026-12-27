/**
 * What an app may do with an account, in the two levels the owner chooses between.
 *
 * The server grants an installed app only what its manifest asks for: every required operation, and any of the
 * optional ones. A level is a choice among those.
 * @stability unstable
 * @since 0.0.1
 */
import type { Requirement } from "@envoyos/protocol/Integrations"

import { canUseAccounts, type ServiceApp } from "../atoms/apps.ts"
import type { Binding } from "./binding.ts"
import type { ToolOperation } from "./toolOperation.ts"

/**
 * The two levels an access control offers.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccessLevel = "read" | "change"

/**
 * The label each level shows.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const accessLabels: Readonly<Record<AccessLevel, string>> = {
  read: "Read only",
  change: "Read and change"
}

/**
 * One app's request for an account of one provider. A static app asks for nothing by itself, so the owner names the
 * connection and picks what it reaches.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccessAsk {
  /** Stable among the asks for one provider. An app can ask twice. */
  readonly id: string
  readonly app: ServiceApp
  readonly slot: string
  readonly kind: string
  readonly purpose?: string | undefined
  readonly multiple: boolean
  readonly fixed: boolean
  readonly required: ReadonlyArray<string>
  readonly optional: ReadonlyArray<string>
}

/**
 * The ask of an app's own requirement.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const askOf = (app: ServiceApp, requirement: typeof Requirement.Type): AccessAsk => ({
  id: app.id + "/" + requirement.slot,
  app,
  slot: requirement.slot,
  kind: requirement.kind,
  purpose: requirement.purpose,
  multiple: requirement.multiple,
  fixed: true,
  required: requirement.operations,
  optional: requirement.optionalOperations ?? []
})

/**
 * Every ask for an account of `provider`, from the apps that may use accounts now. A static app may use all of the
 * provider's operations on `kind`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function asksFor(
  apps: ReadonlyArray<ServiceApp>,
  provider: string,
  operations: ReadonlyArray<ToolOperation>,
  kind = ""
): ReadonlyArray<AccessAsk> {
  const offered = operations.filter((item) => item.provider === provider)
  const target = kind || offered[0]?.target || ""

  return apps.filter(canUseAccounts).flatMap((app): ReadonlyArray<AccessAsk> =>
    app.installation
      ? (app.installation.connections ?? []).filter((item) => item.provider === provider).map((item) =>
        askOf(app, item)
      )
      : [{
        id: app.id,
        app,
        slot: provider,
        kind: target,
        multiple: false,
        fixed: false,
        required: [],
        optional: offered.filter((item) => item.target === target).map((item) => item.name)
      }]
  )
}

/**
 * The slot an ask fills with `account`. An ask that takes several accounts has one slot for each.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const slotOf = (ask: AccessAsk, account: string) => ask.multiple ? ask.slot + "." + account : ask.slot

/**
 * The grant that fills `ask` with `account`, active or not. `account` matters only to an ask that takes several.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function grantOf(bindings: ReadonlyArray<Binding>, ask: AccessAsk, account: string) {
  const rows = bindings.filter((row) => row.app === ask.app.id)
  // The owner names a static app's slots, so any of them may hold this account.
  const named = ask.fixed ? undefined : rows.find((row) => row.connection === account && row.active)

  return named ?? rows.find((row) => row.slot === slotOf(ask, account))
}

/**
 * The operations of each level of `ask`. A level the ask has no use for is absent: an app that must change things has
 * no read only level, and one that only reads has no other. `allowed` narrows both to what the target permits.
 *
 * ```ts
 * import { accessLevels } from "./features/connections/model/access.ts"
 *
 * accessLevels(ask, operations) // { read: ["github.issues.list"], change: ["github.issues.list", "github.issues.create"] }
 * ```
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function accessLevels(
  ask: Pick<AccessAsk, "required" | "optional">,
  operations: ReadonlyArray<ToolOperation>,
  allowed?: ReadonlyArray<string>
): Partial<Record<AccessLevel, ReadonlyArray<string>>> {
  const reads = new Set(operations.filter((item) => item.risk === "read").map((item) => item.name))
  const optional = allowed ? ask.optional.filter((name) => allowed.includes(name)) : ask.optional
  const change = [...ask.required, ...optional]
  const read = [...ask.required, ...optional.filter((name) => reads.has(name))]

  if (change.every((name) => reads.has(name))) return { read }
  if (!read.length || ask.required.some((name) => !reads.has(name))) return { change }

  return { read, change }
}

/**
 * The level that grants exactly `granted`, or `undefined` for a hand-picked set.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function levelOf(
  levels: Partial<Record<AccessLevel, ReadonlyArray<string>>>,
  granted: ReadonlyArray<string>
): AccessLevel | undefined {
  const same = (names?: ReadonlyArray<string>) =>
    names?.length === granted.length && names.every((name) => granted.includes(name))

  return same(levels.read) ? "read" : same(levels.change) ? "change" : undefined
}

/**
 * What granted operations amount to, as lists show it.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function accessLabel(granted: ReadonlyArray<string>, operations: ReadonlyArray<ToolOperation>): string {
  if (!granted.length) return ""

  const reads = granted.every((name) => operations.find((item) => item.name === name)?.risk === "read")

  return accessLabels[reads ? "read" : "change"]
}

const targetNames: Readonly<Record<string, string>> = {
  account: "Account",
  repository: "Repository",
  calendar: "Calendar",
  tasklist: "Task list",
  file: "File",
  document: "Document",
  spreadsheet: "Spreadsheet",
  presentation: "Presentation",
  project: "Project",
  vercelProject: "Project",
  cloudflareAccount: "Cloudflare account",
  zone: "Domain",
  server: "Server",
  mailbox: "Mailbox"
}

/**
 * The name of a kind of target, such as "Repository".
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export const targetName = (kind: string) => targetNames[kind] ?? "Item"
