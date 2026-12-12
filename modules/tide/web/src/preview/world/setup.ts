// What the app changes about the person's setup, kept across reloads: settings, and accounts added, edited, archived,
// restored and deleted.
import { Account, type AccountChanges, type AccountInput } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { Settings } from "@envoyos/tide-domain/settings/Settings"
import { User } from "@envoyos/tide-domain/users/User"
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { defineAction } from "../store.ts"
import { freshAccount } from "./cast.ts"
import { accountRecordOf, type World } from "./World.ts"

export const renameProfile = defineAction("renameProfile", (world, name) => {
  world.user = new User({ ...world.user, name: String(name) })
})

export const setPhoto = defineAction("setPhoto", (world, encoded) => {
  world.photo = encoded === null ? null : Schema.decodeSync(Schema.Uint8ArrayFromBase64)(String(encoded))
})

/** Settings changed (`changes` as JSON; `pausedUntil` in epoch milliseconds). */
export const updateSettings = defineAction("updateSettings", (world, json) => {
  const changes = JSON.parse(String(json)) as Partial<
    Pick<Settings, "timeZone" | "quietHours" | "agent" | "models" | "spend"> & {
      notifications: Omit<Settings["notifications"], "pausedUntil"> & { pausedUntil: number | null }
    }
  >
  const notifications = changes.notifications === undefined ? world.settings.notifications : {
    ...changes.notifications,
    pausedUntil: changes.notifications.pausedUntil === null
      ? null
      : DateTime.makeUnsafe(changes.notifications.pausedUntil)
  }
  world.settings = new Settings({ ...world.settings, ...changes, notifications })
})

/** A new account, from what the person typed (`input` as JSON): nothing captured yet. */
export const createAccount = defineAction("createAccount", (world, json) => {
  const input = JSON.parse(String(json)) as AccountInput
  const n = Math.max(0, ...world.accounts.map((record) => record.cast.n)) + 1
  world.accounts.push(accountRecordOf(world.cast, { ...freshAccount(n), ...input }, world.now))
})

const changeAccount = (world: World, id: unknown, change: (account: Account) => Partial<Account>) => {
  const record = world.accounts.find((each) => each.account.id === id)
  if (record !== undefined) record.account = new Account({ ...record.account, ...change(record.account) })
}

/** An account's profile changed (`changes` as JSON). */
export const updateAccount = defineAction("updateAccount", (world, id, json) => {
  const changes = JSON.parse(String(json)) as AccountChanges
  changeAccount(world, id, () => changes)
})

/** An account archived (`archived` true) or restored. */
export const archiveAccount = defineAction("archiveAccount", (world, id, archived) => {
  changeAccount(world, id, () => ({ archivedAt: archived === true ? DateTime.makeUnsafe(Date.now()) : null }))
})

/** An account deleted, with its suggestions. */
export const deleteAccount = defineAction("deleteAccount", (world, id) => {
  world.accounts = world.accounts.filter((record) => record.account.id !== id)
  world.suggestions = world.suggestions.filter((record) => record.suggestion.accountId !== (id as AccountId))
})
