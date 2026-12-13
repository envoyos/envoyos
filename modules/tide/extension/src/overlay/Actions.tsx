import type { XPostId } from "@envoyos/tide-domain/Ids"
import { DropMark } from "@envoyos/tide-ui/tide/logo"
import { PostDot } from "@envoyos/tide-ui/tide/overlay/post-dot"
import { useCallback } from "react"
import type { View } from "../shared/Overlay.ts"
import type { OverlaySettings } from "../shared/Settings.ts"

export function Actions({ postId, view, settings, onOpen }: {
  readonly postId: XPostId
  readonly view: View | null
  readonly settings: OverlaySettings
  readonly onOpen: (id: XPostId) => void
}) {
  const post = view?.posts.find((entry) => entry.postId === postId)
  const account = view?.accounts.find((a) => a.id === (post?.open ?? post?.posted)?.accountId)
  const open = useCallback(() => {
    if (settings.ask) onOpen(postId)
  }, [onOpen, postId, settings.ask])
  return (
    <span className="inline-flex items-center">
      {settings.dots && account && (
        <PostDot
          colour={account.colour}
          handle={account.handle}
          state={post?.open ? "open" : "posted"}
          angle={post?.open?.angle ?? null}
          onOpen={open}
        />
      )}
      {settings.ask && (
        <button
          type="button"
          aria-label="Ask tide"
          title="Ask tide"
          className="inline-flex size-8 items-center justify-center rounded-full text-[#1d9bf0] hover:bg-hover hover:text-accent focus-ring"
          onClick={open}
        >
          <DropMark size={19} />
        </button>
      )}
    </span>
  )
}
