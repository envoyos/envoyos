import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { PostCard as Card } from "@envoyos/tide-domain/library/PostCard"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ChevronDownIcon } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { PostLink } from "../../../components/RouteLinks.tsx"
import { useAskAbout } from "../../../hooks/useAskAbout.ts"
import { personPostsAtom } from "../atoms/people.ts"

export function PersonPost({ card, account }: { readonly card: Card; readonly account: AccountId | undefined }) {
  const link = useMemo(() => <PostLink postId={card.post.id} />, [card.post.id])
  const ask = useAskAbout(card.post.id, account)
  return <PostCard card={card} variant="compact" link={link} onAsk={ask} />
}
interface Props {
  readonly handle: string
  readonly account: AccountId
}
function Preview({ handle, account }: Props) {
  const posts = useAtomValue(personPostsAtom(handle))
  const retry = useAtomRefresh(personPostsAtom(handle))
  if (AsyncResult.isFailure(posts)) return <LoadProblem onRetry={retry}>Couldn’t load posts.</LoadProblem>
  if (!AsyncResult.isSuccess(posts)) {
    return (
      <Skeleton loading label="Loading post">
        <div className="h-32 rounded-xl" />
      </Skeleton>
    )
  }
  const latest = posts.value.items[0]
  return latest
    ? <PersonPost card={latest} account={account} />
    : <p className="text-sm text-fg-muted">No posts captured yet.</p>
}

export function LatestPost({ handle, account }: Props) {
  const [expanded, setExpanded] = useState(false)
  const toggle = useCallback(() => setExpanded((value) => !value), [])
  return (
    <>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggle}
        className="relative flex min-h-8 w-fit items-center gap-1 rounded-md text-[13px] font-medium text-accent outline-none focus-ring hover:underline"
      >
        Latest post <ChevronDownIcon aria-hidden="true" className={expanded ? "size-4 rotate-180" : "size-4"} />
      </button>
      {expanded && (
        <div className="relative min-w-0 max-sm:-ms-14">
          <Preview handle={handle} account={account} />
        </div>
      )}
    </>
  )
}
