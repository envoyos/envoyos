import type { AccountRole } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { previewId } from "./ids.ts"

export type ScenarioId = "newPerson" | "heavy"

/** A scenario the panel offers, and whether this checkout can run it. */
export interface Scenario {
  readonly id: ScenarioId
  readonly label: string
  readonly description: string
}

export const SCENARIOS: ReadonlyArray<Scenario> = [
  {
    id: "newPerson",
    label: "New person",
    description: "Just joined: no accounts, nothing captured, no suggestions or plan. Every empty state."
  },
  {
    id: "heavy",
    label: "Heavy",
    description: "Two example accounts with posts, suggestions and growth history."
  }
]

export const scenarioOf = (asked: string): ScenarioId =>
  asked.replaceAll("-", "").toLowerCase() === "newperson" ? "newPerson" : "heavy"

/** One of the person's X accounts, as the world grows it. */
export interface CastAccount {
  readonly id: AccountId
  /** Its number in the world: posts, people and suggestions are made per account from it. */
  readonly n: number
  readonly handle: string
  readonly name: string
  readonly colour: string
  readonly hue: number
  /** `main` when not given. */
  readonly role?: AccountRole
  readonly followers: number
  /** Followers gained over the last week. */
  readonly weekGain: number
  readonly verified: boolean
  /** How long ago the extension last captured it: fresh (minutes), stale (days), or never. */
  readonly capture: "fresh" | "stale" | "never"
  readonly ageDays: number
  /** The topic its feed and suggestions are about (`posts.ts`). */
  readonly topic: "indie" | "launch" | "design"
}

export interface Cast {
  readonly scenario: ScenarioId
  readonly userId: UserId
  readonly userName: string
  readonly accounts: ReadonlyArray<CastAccount>
}

export const USER_ID = previewId("user", 1) as UserId

/** New person's cast: just joined, no accounts yet. */
export const NEW_PERSON: Cast = { scenario: "newPerson", userId: USER_ID, userName: "Maya Okafor", accounts: [] }

/** An account the panel adds: just connected, nothing captured yet. */
export const freshAccount = (n: number): CastAccount => ({
  id: previewId("account", n) as AccountId,
  n,
  handle: `newaccount${n}`,
  name: `New account ${n}`,
  colour: "#f76b15",
  hue: 25,
  followers: 0,
  weekGain: 0,
  verified: false,
  capture: "never",
  ageDays: 0,
  topic: "indie"
})
