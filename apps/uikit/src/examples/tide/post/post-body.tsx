import { UsersIcon } from "lucide-react"
import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { ArticleCard } from "./article-card.tsx"
import { LinkCard } from "./link-card.tsx"
import { MediaGrid } from "./media-grid.tsx"
import { postUrl } from "./post-byline.tsx"
import { PostPoll } from "./post-poll.tsx"
import { PostText } from "./post-text.tsx"
import { QuotedPost } from "./quoted-post.tsx"

/**
 * What a post holds under its byline, as X's timeline shows it: the text (a long post cut with "Show more"), its
 * media, poll or article, the post it quotes, its link card when nothing else takes the space, and a community note.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostBody(
  { card, now, className }: { readonly card: PostCardData; readonly now: Date; readonly className?: string }
) {
  const { post, author, quoted } = card
  const href = postUrl(post, author)
  const media = post.media.length > 0
  const showsCard = post.card !== null && !media && post.article === null && post.poll === null && quoted === null

  return (
    <div data-slot="post-body" className={cn("flex min-w-0 flex-col gap-3", className)}>
      <PostText post={post} expandable />
      {media ? <MediaGrid media={post.media} sensitive={post.sensitive} /> : null}
      {post.poll === null ? null : <PostPoll poll={post.poll} now={now} />}
      {post.article === null ? null : <ArticleCard article={post.article} href={href} />}
      {quoted === null ? null : <QuotedPost post={quoted.post} author={quoted.author} now={now} small={media} />}
      {showsCard && post.card !== null ? <LinkCard card={post.card} /> : null}
      {post.communityNote === null ? null : (
        <aside className="flex flex-col gap-1 rounded-2xl p-3 shadow-hairline">
          <p className="flex items-center gap-1.5 text-[15px] leading-5 font-bold text-fg">
            <UsersIcon aria-hidden="true" className="size-4 text-icon" />
            Readers added context
          </p>
          <p className="text-[15px] leading-5 whitespace-pre-wrap text-fg">{post.communityNote}</p>
        </aside>
      )}
    </div>
  )
}
