import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Subject } from "@envoyos/tide-domain/ask/Conversation"
import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
import type { MediaId, XPostId } from "@envoyos/tide-domain/Ids"
import { Button } from "@envoyos/tide-ui/button"
import { Spinner } from "@envoyos/tide-ui/spinner"
import { AnsweredPost } from "@envoyos/tide-ui/tide/replies/reply-row"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ImageIcon, LinkIcon, TextQuoteIcon, XIcon } from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"
import { draftImagesAtom } from "../../../atoms/draftImages.ts"
import { targetPostAtom } from "../../../atoms/posts.ts"
import { appName } from "../../../lib/identity.ts"

const FRAME = "flex min-h-[72px] items-center gap-3 rounded-2xl bg-field px-3.5 py-3"
const LINK = <LinkIcon />
const IMAGE = <ImageIcon />
const TEXT = <TextQuoteIcon />
const UPLOADING = <Spinner size={14} />

function Line({ icon, children, onClear }: {
  readonly icon: ReactNode
  readonly children: ReactNode
  readonly onClear: (() => void) | undefined
}) {
  return (
    <div className={FRAME}>
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-bg-3 text-icon [&_svg]:size-4"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 text-[14px] leading-5 text-fg">{children}</div>
      {onClear === undefined ?
        null :
        (
          <Button variant="ghost" size="icon-xs" aria-label="Ask about something else" onClick={onClear}>
            <XIcon aria-hidden="true" />
          </Button>
        )}
    </div>
  )
}

/** A post tide captured as its card; `children` while it isn't one tide has. */
function CapturedPost({ id, children, onClear }: {
  readonly id: XPostId
  readonly children: ReactNode
  readonly onClear: (() => void) | undefined
}) {
  const [now] = useState(() => new Date())
  const post = useAtomValue(targetPostAtom(id))
  const clear = useMemo(
    () =>
      onClear && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="-my-1 -me-1 text-fg-muted"
          aria-label="Ask about something else"
          onClick={onClear}
        >
          <XIcon aria-hidden="true" />
        </Button>
      ),
    [onClear]
  )
  if (AsyncResult.isSuccess(post) && post.value !== null) {
    return (
      <div className="rounded-2xl border border-divider bg-field p-3 sm:p-4">
        <AnsweredPost target={post.value} now={now} action={clear} />
      </div>
    )
  }
  if (AsyncResult.isInitial(post)) {
    return (
      <div className={FRAME}>
        <Spinner label="Loading the post" />
      </div>
    )
  }
  return children
}

function Screenshot({ id, onClear }: { readonly id: MediaId; readonly onClear: (() => void) | undefined }) {
  const links = useAtomValue(draftImagesAtom(id))
  const url = AsyncResult.isSuccess(links) ? links.value[0]?.url : undefined
  const thumbnail = useMemo(
    () => url === undefined ? IMAGE : <img src={url} alt="" className="size-full object-cover" />,
    [url]
  )
  return <Line icon={thumbnail} onClear={onClear}>Your screenshot</Line>
}

/**
 * What a conversation is about, at the top of the sheet: a captured post as its card, a link (as the post when tide
 * captured it), your screenshot, or the text you pasted. Before the conversation starts, ✕ clears it.
 */
export function SubjectCard({ subject, uploading, onClear }: {
  readonly subject: Subject | null
  /** A pasted screenshot on its way up. */
  readonly uploading: boolean
  readonly onClear?: (() => void) | undefined
}) {
  if (uploading) return <Line icon={UPLOADING} onClear={undefined}>Uploading your screenshot</Line>
  if (subject === null) return null
  switch (subject._tag) {
    case "Post":
      return (
        <CapturedPost onClear={onClear} id={subject.postId}>
          <Line icon={TEXT} onClear={onClear}>A post {appName} hasn't captured</Line>
        </CapturedPost>
      )
    case "Link": {
      const line = (
        <Line icon={LINK} onClear={onClear}>
          <span className="block truncate">{subject.url}</span>
        </Line>
      )
      const postId = Option.getOrNull(postIdOfLink(subject.url))
      return postId === null ? line : <CapturedPost onClear={onClear} id={postId}>{line}</CapturedPost>
    }
    case "Screenshot":
      return <Screenshot id={subject.mediaId} onClear={onClear} />
    case "Text":
      return (
        <Line icon={TEXT} onClear={onClear}>
          <span className="line-clamp-2 text-pretty">{subject.text}</span>
        </Line>
      )
  }
}
