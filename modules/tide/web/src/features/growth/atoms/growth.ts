import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { audienceAtom, growthAtom, resultPostsAtom } from "../../../atoms/results.ts"
import type { AccountReads } from "../model/growth.ts"

/**
 * Growth's data for the accounts shown that are verified (only those have posts and analytics of their own), each
 * account's three reads together; a failure of any fails it.
 */
export const scopedGrowthAtom = Atom.make((get): AsyncResult.AsyncResult<ReadonlyArray<AccountReads>, unknown> =>
  AsyncResult.flatMap(get(scopedAccountsAtom), (accounts) =>
    AsyncResult.all(
      accounts
        .filter((account) => account.verifiedAt !== null)
        .map((account) =>
          AsyncResult.all({
            accountId: AsyncResult.success(account.id),
            growth: get(growthAtom(account.id)),
            posts: get(resultPostsAtom(account.id)),
            audience: get(audienceAtom(account.id))
          })
        )
    ))
)
