import type { DeviceId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import {
  accountsReactivityKey,
  devicesReactivityKey,
  liveReactivityKey,
  modelsReactivityKey,
  TideApiClient
} from "../../../lib/api/client.ts"

/** Devices: their list, made, renamed and revoked. */
export { devicesReactivityKey }

/** Passkeys, sessions and the security log, which every change to them writes. */
export const securityReactivityKey = "security"

/** The linked Telegram chat. */
export const telegramReactivityKey = "telegram"

export const devicesAtom = TideApiClient.query("devices", "list", {
  reactivityKeys: [devicesReactivityKey, liveReactivityKey]
})

export const createDeviceAtom = TideApiClient.mutation("devices", "create")

/** A one-time code the extension pairs with; the device appears once the extension uses it. */
export const pairingAtom = TideApiClient.mutation("devices", "pairing")

/** Renames one device: an atom per device, so renaming two at once never interrupts the first. */
export const renameDeviceAtom = Atom.family((_id: DeviceId) => TideApiClient.mutation("devices", "rename"))

export const revokeDeviceAtom = Atom.family((_id: DeviceId) => TideApiClient.mutation("devices", "revoke"))

/** A page of the security log, newest first: the first page, or the one after a page's `nextPageToken`. */
export const securityLogAtom = Atom.family((pageToken: string) =>
  TideApiClient.query("security", "events", {
    query: pageToken === "" ? { pageSize: 20 } : { pageSize: 20, pageToken },
    reactivityKeys: [securityReactivityKey, liveReactivityKey]
  })
)

export const telegramLinkAtom = TideApiClient.query("telegram", "link", {
  reactivityKeys: [telegramReactivityKey, liveReactivityKey]
})

export const telegramLinkCodeAtom = TideApiClient.mutation("telegram", "linkCode")

export const unlinkTelegramAtom = TideApiClient.mutation("telegram", "unlink")

export const telegramTestAtom = TideApiClient.mutation("telegram", "test")

export const mcpConfigAtom = TideApiClient.query("mcp", "config", {})

export const captureHealthAtom = TideApiClient.query("captures", "health", {
  reactivityKeys: [accountsReactivityKey, liveReactivityKey]
})

/** The user's rebuilds from stored captures, newest first. */
export const rebuildsAtom = TideApiClient.query("captures", "rebuilds", { reactivityKeys: [liveReactivityKey] })

export const storageAtom = TideApiClient.query("me", "storage", { reactivityKeys: [liveReactivityKey] })

/** The archived accounts, newest change last. */
export const archivedAccountsAtom = TideApiClient.query("accounts", "list", {
  query: { archived: "true" },
  reactivityKeys: [accountsReactivityKey, liveReactivityKey]
})

export const updateAccountAtom = Atom.family((_id: string) => TideApiClient.mutation("accounts", "update"))

export const archiveAccountAtom = Atom.family((_id: string) => TideApiClient.mutation("accounts", "archive"))

export const restoreAccountAtom = Atom.family((_id: string) => TideApiClient.mutation("accounts", "restore"))

export const renameMeAtom = TideApiClient.mutation("me", "rename")

/** The models' spend by UTC day, job and model, the last 30 days. */
export const modelsSpendAtom = TideApiClient.query("models", "spend", {
  query: {},
  reactivityKeys: [modelsReactivityKey, liveReactivityKey]
})
