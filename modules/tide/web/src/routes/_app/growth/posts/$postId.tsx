import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { XPostId } from "@envoyos/tide-domain/Ids"
import { createFileRoute, notFound } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useCallback, useMemo } from "react"
import { accountsAtom, scopedAccountsAtom } from "../../../../atoms/accounts.ts"
import { askSheetAtom } from "../../../../atoms/askSheet.ts"
import { settingsAtom } from "../../../../atoms/settings.ts"
import { postStoryAtom } from "../../../../features/growth/atoms/results.ts"
import { PostStoryScreen } from "../../../../features/growth/screens/PostStoryScreen.tsx"
import { MemorySection } from "../../../../features/memory/components/MemorySection.tsx"
import { preload } from "../../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../../lib/documentHead.ts"

const isPostId = Schema.is(XPostId)

export const Route = createFileRoute("/_app/growth/posts/$postId")({
  params: {
    // An id X never made can't be a post of the user's: the frame's not-found screen says so.
    parse: ({ postId }) => {
      if (!isPostId(postId)) throw notFound()
      return { postId }
    },
    stringify: ({ postId }) => ({ postId })
  },
  head: () => ({ meta: [{ title: pageTitle("Post results") }] }),
  loader: ({ params }) => preload([scopedAccountsAtom, settingsAtom, postStoryAtom(params.postId)]),
  component: PostStoryRoute
})

// Repurpose's first prompts: each kind the post can become, then a post for each of the other accounts.
const startersFor = (account: Account, accounts: ReadonlyArray<Account>): Readonly<Record<string, string>> => ({
  "Into a thread": "Turn this into a thread.",
  "Into an article": "Turn this into an article.",
  "Into a video idea": "Turn this into a video idea.",
  "Into a visual": "Turn this into a visual.",
  ...Object.fromEntries(
    accounts.filter((each) => each.id !== account.id).map((
      each
    ) => [`Into a post for @${each.handle}`, `Turn this into a post for @${each.handle}.`])
  )
})

// The post's memory comes from the memory feature, and Repurpose opens Ask's sheet: the route composes both.
function PostStoryRoute() {
  const { postId } = Route.useParams()
  const memory = useMemo(() => <MemorySection scope="post" postId={postId} />, [postId])
  const accounts = useAtomValue(accountsAtom)
  const openAsk = useAtomSet(askSheetAtom)
  const repurpose = useCallback((account: Account) =>
    openAsk({
      _tag: "New",
      subject: { _tag: "Post", postId },
      account: account.id,
      intent: "repurpose",
      starters: startersFor(account, AsyncResult.isSuccess(accounts) ? accounts.value : [])
    }), [accounts, openAsk, postId])
  return <PostStoryScreen postId={postId} memory={memory} onRepurpose={repurpose} />
}
