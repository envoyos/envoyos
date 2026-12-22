/**
 * The account slice: the workspace's setup state, the owner's sign-in, guests, passkeys, recovery codes, pending
 * pairings and invitations, and which account screen `/auth` opens. Every secret here is made up and shown in the
 * panel, so a reviewer can type it into the real forms.
 * @stability unstable
 * @since 0.0.1
 */
import type { PairingRequest } from "@envoyos/protocol/IdentityDevices"

import { type Cast, guestId, ownerId } from "../cast.ts"
import { seededPasskeys } from "./passkeys.ts"

/**
 * How far first setup got: the same values `/public/owner.json` reports.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type SetupState = "browser" | "protected" | "recovery" | "expired" | "complete"

/**
 * Which sign-in option panel, invitation link or claim link `/auth` opens with, as the URL would carry it live.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Entry {
  readonly page?: "recover" | "invite" | "passkeys" | "pairing" | undefined
  readonly link?: string | undefined
  readonly claim?: string | undefined
}

/**
 * A registered passkey and the account it signs in.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PasskeyRecord {
  readonly id: string
  readonly publicKey: string
  readonly account: string
  readonly kind: "owner" | "guest"
}

/**
 * A guest. `approved` is false until the owner confirms a guest who joined in preview.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Guest {
  readonly id: string
  readonly name: string
  readonly apps: ReadonlyArray<string>
  readonly approved: boolean
}

/**
 * An invitation. `code` is what a guest pastes. `link` and `email` are the mailed link and its emailed code.
 * `claimedBy` is the guest who accepted it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Invitation {
  readonly code: string
  readonly link: string
  readonly email: string
  readonly claimedBy: string | null
}

/**
 * A device asking to pair, by its pairing code.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Pairing {
  readonly code: string
  readonly request: typeof PairingRequest.Type
  readonly approved: boolean
}

/**
 * The account slice. `opened` counts the panel's flow choices, so `/auth` opens afresh on each one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Account {
  readonly setup: SetupState
  readonly entry: Entry
  readonly opened: number
  readonly secret: string
  readonly owner: {
    readonly id: string
    readonly name: string | null
    readonly username: string
    readonly password: string
  } | null
  readonly workspace: string | null
  readonly codes: ReadonlyArray<string>
  readonly guests: ReadonlyArray<Guest>
  readonly lastGuest: string | null
  readonly passkeys: ReadonlyArray<PasskeyRecord>
  readonly pairings: ReadonlyArray<Pairing>
  readonly invitations: ReadonlyArray<Invitation>
  readonly issued: number
}

// Every made-up secret has the live format: 43 base64url characters.
const secret43 = (prefix: string) => prefix.padEnd(43, "0")

/**
 * The eight recovery codes of the `issue`th batch.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const recoveryCodes = (issue: number) =>
  Array.from({ length: 8 }, (_, index) => secret43("recovery-" + issue + "-" + (index + 1) + "-"))

/**
 * The `n`th invitation, counting from 1.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const invitation = (n: number): Invitation => ({
  code: "invite-" + n,
  link: secret43("link-" + n + "-"),
  email: String(10_000_000 + n * 1111),
  claimedBy: null
})

/**
 * The `n`th pairing request, counting from 1. The second is Journal's browser extension, an installed app's client
 * with the scopes Journal declares. Every other one is a terminal. Each may pair until an hour after `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const pairing = (n: number, now: number): Pairing => ({
  code: "1A2B-3C4D-5E6F-" + (0x7a00 + n).toString(16).toUpperCase(),
  request: n === 2
    ? {
      label: "Journal for Firefox",
      kind: "app",
      app: "journal",
      actions: [],
      resource: null,
      pairUntil: now + 60 * 60_000,
      application: {
        name: "Journal",
        scopes: [
          { name: "entries.write", label: "Save clipped pages as entries", risk: "write" },
          { name: "entries.read", label: "Read your entries", risk: "read" }
        ]
      }
    }
    : {
      label: n === 1 ? "Studio laptop" : "Terminal " + n,
      kind: "terminal",
      app: "system",
      actions: ["inspect"],
      resource: null,
      pairUntil: now + 60 * 60_000
    },
  approved: false
})

/**
 * The account slice of `cast`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeAccount = (cast: Cast, now: number): Account => ({
  setup: cast.owner ? "complete" : "browser",
  entry: {},
  opened: 0,
  secret: secret43("enrollment-secret-"),
  owner: cast.owner && { id: ownerId, ...cast.owner },
  workspace: cast.owner && "Morgan household",
  codes: cast.owner ? recoveryCodes(1) : [],
  guests: cast.guests.map((guest) => ({ ...guest, approved: true })),
  lastGuest: cast.guests[0]?.id ?? null,
  passkeys: seededPasskeys(cast).map(({ credential, kind, account }) => ({
    id: credential.id,
    publicKey: credential.publicKey,
    account,
    kind
  })),
  pairings: Array.from({ length: cast.pairings }, (_, index) => pairing(index + 1, now)),
  invitations: Array.from({ length: cast.invitations }, (_, index) => invitation(index + 1)),
  issued: 1
})

/**
 * The id the next guest to join takes.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const nextGuest = (account: Account) => guestId(account.guests.length + 1)
