import type { PostCard as PostCardData } from "@envoyos/tide-domain/library/PostCard"
import { Skeleton } from "@envoyos/tide-ui/skeleton"
import { PostCard } from "@envoyos/tide-ui/tide/post/post-card"
import { type ReactNode, useMemo } from "react"
import { ListFooter } from "../../../components/ListFooter.tsx"
import { PostLink } from "../../../components/RouteLinks.tsx"
import { WindowList } from "../../../components/WindowList.tsx"
import { useAskAbout } from "../../../hooks/useAskAbout.ts"
import type { Paged } from "../../../hooks/usePaged.ts"
import { SAMPLE_POST } from "../../../lib/samples.ts"

const SAMPLE_CARD = <PostCard card={SAMPLE_POST} />
const MORE = <Skeleton loading label="Loading more posts">{SAMPLE_CARD}</Skeleton>

/** The skeleton of a list of posts: three cards. */
export const POSTS_LOADING = (
  <Skeleton loading label="Loading posts">
    <div className="flex w-full min-w-0 flex-col">
      {SAMPLE_CARD}
      {SAMPLE_CARD}
      {SAMPLE_CARD}
    </div>
  </Skeleton>
)

function Result({ card, context }: { readonly card: PostCardData; readonly context?: ReactNode }) {
  const link = useMemo(() => <PostLink postId={card.post.id} />, [card.post.id])
  const ask = useAskAbout(card.post.id)
  return <PostCard card={card} link={link} onAsk={ask} {...(context === undefined ? {} : { context })} />
}

/** Posts as X shows them, each opening its page in the library; only those near the screen are mounted. */
export function PostResults<A>({
  list,
  items,
  cardOf,
  contextOf,
  label
}: {
  readonly list: Paged<A>
  readonly items: ReadonlyArray<A>
  readonly cardOf: (item: A) => PostCardData
  readonly contextOf?: (item: A) => ReactNode
  readonly label: string
}) {
  const keyOf = useMemo(() => (item: A) => cardOf(item).post.id as string, [cardOf])
  const render = useMemo(
    () => (item: A) => {
      const context = contextOf?.(item)
      return <Result card={cardOf(item)} {...(context === undefined ? {} : { context })} />
    },
    [cardOf, contextOf]
  )
  return (
    <div className="flex w-full min-w-0 flex-col">
      <WindowList gap={0} items={items} keyOf={keyOf} estimate={240} render={render} label={label} />
      <ListFooter list={list} loading={MORE} problem="Couldn't load more posts." />
    </div>
  )
}
