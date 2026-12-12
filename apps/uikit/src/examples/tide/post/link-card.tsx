import { LinkIcon } from "lucide-react"
import type { XCard } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { PostPhoto } from "./post-photo.tsx"

const FRAME =
  "outline-none focus-ring transition-[background-color,scale] duration-150 ease-quick-out active:scale-[0.99] motion-reduce:transition-none"

/**
 * A post's link card as X draws it. `summary_large_image`: the wide image in a rounded frame with the title over its
 * lower corner, then "From" the site under it. Otherwise the small card: a square image beside the site, title and
 * description. The whole card is the link.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function LinkCard({ card, className }: { readonly card: XCard; readonly className?: string }) {
  if (card.url === null) {
    return null
  }
  if (card.kind === "summary_large_image" && card.image !== null) {
    return (
      <a
        data-slot="link-card"
        data-kind="large"
        href={card.url}
        target="_blank"
        rel="noreferrer"
        className={cn("group/link flex flex-col gap-1 rounded-2xl", FRAME, className)}
      >
        <span className="relative block aspect-[1.91/1] w-full overflow-hidden rounded-2xl bg-bg-3 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
          <PostPhoto
            url={card.image.url}
            width={card.image.width}
            alt={null}
            sizes="(min-width: 640px) 560px, 100vw"
            className="absolute inset-0"
          />
          {card.title === null ?
            null :
            (
              <span className="absolute bottom-3 left-3 max-w-[calc(100%-24px)] truncate rounded-[4px] bg-black/75 px-1.5 text-[13px] leading-[18px] text-white">
                {card.title}
              </span>
            )}
        </span>
        {card.domain === null ?
          null :
          (
            <span className="truncate text-[13px] leading-4 text-fg-muted group-hover/link:underline">
              From {card.domain}
            </span>
          )}
      </a>
    )
  }
  return (
    <a
      data-slot="link-card"
      data-kind="small"
      href={card.url}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "group/link flex flex-row items-stretch overflow-hidden rounded-2xl shadow-hairline hover:bg-hover",
        FRAME,
        className
      )}
    >
      <span className="relative grid w-[88px] shrink-0 place-items-center self-stretch overflow-hidden bg-bg-3 shadow-[1px_0_0_var(--color-border)] sm:w-[130px]">
        {card.image === null ?
          <LinkIcon aria-hidden="true" className="size-5 text-icon" strokeWidth={1.75} /> :
          (
            <PostPhoto
              url={card.image.url}
              width={card.image.width}
              alt={null}
              sizes="130px"
              className="absolute inset-0"
            />
          )}
      </span>
      <span className="flex min-h-[88px] min-w-0 flex-col justify-center gap-0.5 px-3.5 py-3 sm:min-h-[130px]">
        {card.domain === null ?
          null :
          <span className="truncate text-[15px] leading-5 text-fg-muted">{card.domain}</span>}
        {card.title === null ?
          null :
          <span className="line-clamp-2 text-[15px] leading-5 text-fg">{card.title}</span>}
        {card.description === null ?
          null :
          <span className="line-clamp-2 text-[15px] leading-5 text-fg-muted">{card.description}</span>}
      </span>
    </a>
  )
}
