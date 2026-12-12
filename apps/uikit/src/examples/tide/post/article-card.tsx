import type { XArticle } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { PostPhoto } from "./post-photo.tsx"

/** X's mark, drawn small beside "Article". */
function XMark({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn("size-3.5 fill-current", className)}>
      <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.72H5.57L16.67 19.2Z" />
    </svg>
  )
}

/**
 * An article on X as a post shows it: its cover, "Article" under X's mark, the title in bold and the first lines. The
 * whole card opens it on X. `bare` drops its own frame, for inside a quoted post.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ArticleCard({
  article,
  href,
  bare = false,
  className
}: {
  readonly article: XArticle
  /** Where it opens: the post that carries it, on X. */
  readonly href: string
  readonly bare?: boolean
  readonly className?: string
}) {
  return (
    <a
      data-slot="article-card"
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "group/article flex flex-col overflow-hidden outline-none focus-ring",
        !bare &&
          "rounded-2xl shadow-hairline transition-[background-color] duration-150 ease-quick-out hover:bg-hover",
        className
      )}
    >
      {article.coverUrl === null ? null : (
        <div className="relative aspect-[5/2] w-full overflow-hidden bg-bg-3">
          <PostPhoto url={article.coverUrl} width={1200} alt={null} sizes="(min-width: 640px) 560px, 100vw" />
        </div>
      )}
      <div className="flex flex-col gap-0.5 px-4 pt-3 pb-3.5">
        <span className="flex items-center gap-1 text-[13px] leading-[18px] font-medium text-fg-muted">
          <XMark />
          Article
        </span>
        <span className="line-clamp-2 text-[17px] leading-6 font-bold text-fg">{article.title}</span>
        {article.previewText === null ?
          null :
          <span className="line-clamp-2 text-[15px] leading-5 text-fg-muted">{article.previewText}</span>}
      </div>
    </a>
  )
}
