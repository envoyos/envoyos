// Who waits for an account's answer: People's Waiting list and Home's slot read the same atoms, so a person marked
// done leaves both at once.
import type { AccountId, XUserId } from "@envoyos/tide-domain/Ids"
import { circleRank } from "@envoyos/tide-domain/people/Circles"
import type { WaitingPerson } from "@envoyos/tide-domain/people/Person"
import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { liveReactivityKey, peopleReactivityKey, TideApiClient } from "../lib/api/client.ts"
import { scopedAccountsAtom } from "./accounts.ts"

// Waiting lasts a week at most, so one page holds everyone on any account that answers its people at all.
const PAGE_SIZE = 100

/**
 * The key a person marked done is held under: one wait for one account. A newer post of theirs starts a new wait, with
 * its own key, so they show again.
 */
export const waitingKey = (waiting: WaitingPerson): string =>
  `${waiting.accountId}:${waiting.person.id}:${waiting.waitingSince.epochMilliseconds}`

/** The waits marked done this session: hidden from every list, whether or not the server has been told yet. */
export const leavingWaitingAtom = Atom.make<Readonly<Record<string, true>>>({}).pipe(Atom.keepAlive)

const pageAtom = Atom.family((account: AccountId) =>
  TideApiClient.query("people", "waiting", {
    query: { account, pageSize: PAGE_SIZE },
    reactivityKeys: [peopleReactivityKey, liveReactivityKey]
  })
)

/** Who waits for `account`'s answer: inner circle first, then the longest waiting, without anyone just marked done. */
export const waitingAtom = Atom.family((account: AccountId) =>
  Atom.make((get) => {
    const leaving = get(leavingWaitingAtom)
    return AsyncResult.map(
      get(pageAtom(account)),
      (page): ReadonlyArray<WaitingPerson> => page.items.filter((waiting) => leaving[waitingKey(waiting)] === undefined)
    )
  })
)

/** Who waits for any account shown, in one list: by circle, then the longest waiting first. */
export const scopedWaitingAtom = Atom.make((get) =>
  AsyncResult.flatMap(get(scopedAccountsAtom), (accounts) =>
    AsyncResult.map(
      AsyncResult.all(accounts.map((account) => get(waitingAtom(account.id)))),
      (lists): ReadonlyArray<WaitingPerson> =>
        lists.flat().toSorted((a, b) =>
          circleRank(a.standing.circle) - circleRank(b.standing.circle) ||
          a.waitingSince.epochMilliseconds - b.waitingSince.epochMilliseconds
        )
    ))
)

/** Tells the server a person needs no answer from an account; the waiting lists read again. */
export const markDoneAtom = Atom.family((_key: string) =>
  TideApiClient.runtime.fn(
    Effect.fnUntraced(function*(input: { readonly accountId: AccountId; readonly xUserId: XUserId }) {
      const client = yield* TideApiClient
      yield* client.people.done({ params: { xUserId: input.xUserId }, payload: { account: input.accountId } })
    }),
    { reactivityKeys: [peopleReactivityKey] }
  )
)
