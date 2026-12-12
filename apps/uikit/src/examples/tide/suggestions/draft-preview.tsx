import { type ReactNode, useCallback, useMemo, useState } from "react"

import { BadgeCheckIcon, ClapperboardIcon, ImageIcon } from "lucide-react"
import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import type { Draft } from "../../domain/suggestions/Draft.ts"
import type { SuggestionKind } from "../../domain/suggestions/Kinds.ts"
import type { XMedia } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { AccountAvatar, type AccountRef } from "../account-avatar.tsx"
import { draftTextParts } from "../post/draft-text.ts"
import { MediaGrid } from "../post/media-grid.tsx"
import { QuotedPost } from "../post/quoted-post.tsx"

/** An image on the draft: a URL to show it, empty while that URL loads (its box waits in the grid). */
export interface PreviewImage {
  readonly id: string
  readonly url: string
}

/** A thread shows this many of its posts until the rest are asked for. */
const THREAD_SHOWN = 2

const ENTITY = "text-x-link"
const NONE: ReadonlyArray<never> = []
const VIDEO_ICON = <ClapperboardIcon aria-hidden="true" className="size-3.5" />
const IMAGE_ICON = <ImageIcon aria-hidden="true" className="size-3.5" />
const LINK = "-ms-1 w-fit rounded-md px-1 text-[14px] leading-5 text-x-link outline-none focus-ring hover:underline"

/** A draft's text with X's line breaks, its links, mentions, hashtags and cashtags in X's link colour. */
function DraftText({ text, clamp, className }: {
  readonly text: string
  readonly clamp: boolean
  readonly className?: string
}) {
  const parts = useMemo(() => draftTextParts(text), [text])
  return (
    <p
      className={cn(
        "text-[15px] leading-5 whitespace-pre-wrap text-fg [overflow-wrap:anywhere]",
        clamp && "line-clamp-3",
        className
      )}
    >
      {parts.map((part, index) =>
        part.kind === "text" ? part.text : (
          // Parts never reorder; the index is their identity.
          // oxlint-disable-next-line react/no-array-index-key
          <span key={index} className={ENTITY}>{part.text}</span>
        )
      )}
    </p>
  )
}

/** The account's name, its check and its handle, as X sets a byline. */
function Byline({ account }: { readonly account: AccountRef }) {
  const name = account.name ?? account.handle
  return (
    <p className="flex min-w-0 items-center gap-1 text-[15px] leading-5">
      <span className="min-w-0 truncate font-bold text-fg">{name}</span>
      {account.verified === true ?
        <BadgeCheckIcon aria-label="Verified" className="size-4 shrink-0 text-x-link" strokeWidth={2.25} /> :
        null}
      <span className="min-w-0 shrink-[2] truncate text-fg-muted">@{account.handle}</span>
    </p>
  )
}

/** The rail between two posts of one conversation, as X draws it under an avatar. */
const RAIL = <span aria-hidden="true" className="mt-1 w-0.5 flex-1 rounded-full bg-border-strong" />

/**
 * One post as X draws it: the avatar (with the rail on to the next post), the byline, then what it holds.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AsPost({ account, rail, children }: {
  readonly account: AccountRef
  readonly rail: boolean
  readonly children: ReactNode
}) {
  return (
    <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-3">
      <div className="flex flex-col items-center">
        <AccountAvatar account={account} size="md" className="size-10" />
        {rail ? RAIL : null}
      </div>
      <div className={cn("flex min-w-0 flex-col gap-1", rail && "pb-4")}>
        <Byline account={account} />
        {children}
      </div>
    </div>
  )
}

const photoOf = (image: PreviewImage): XMedia => ({
  kind: "photo",
  mediaKey: image.id,
  url: image.url,
  width: 0,
  height: 0,
  altText: null
})

function Images({ images, clamp }: { readonly images: ReadonlyArray<PreviewImage>; readonly clamp: boolean }) {
  const media = useMemo(() => images.map(photoOf), [images])
  if (media.length === 0) return null
  return <MediaGrid media={media} className={clamp ? "mt-1.5 max-h-40" : "mt-2"} />
}

/** A small quiet heading inside a draft: "Hook", "Image to make". */
function Label({ icon, children }: { readonly icon?: ReactNode; readonly children: string }) {
  return (
    <p className="flex items-center gap-1.5 text-[13px] leading-[18px] font-medium text-fg-muted">
      {icon}
      {children}
    </p>
  )
}

function Thread({ account, parts, clamp }: {
  readonly account: AccountRef
  readonly parts: ReadonlyArray<{ readonly text: string }>
  readonly clamp: boolean
}) {
  const [unfolded, setUnfolded] = useState(false)
  const unfold = useCallback(() => setUnfolded(true), [])
  const shown = unfolded ? parts : parts.slice(0, THREAD_SHOWN)
  const folded = parts.length - shown.length
  return (
    <>
      {shown.map((part, index) => (
        // Posts of a thread are positional; the index is their identity.
        // oxlint-disable-next-line react/no-array-index-key
        <AsPost key={index} account={account} rail={index < shown.length - 1 || folded > 0}>
          <DraftText text={part.text} clamp={clamp} />
        </AsPost>
      ))}
      {folded === 0 ? null : (
        <button type="button" onClick={unfold} className={cn(LINK, "ms-[52px] mt-1")}>
          {folded === 1 ? "Show 1 more post" : `Show ${folded} more posts`}
        </button>
      )}
    </>
  )
}

function Article({ title, parts, clamp }: {
  readonly title: string
  readonly parts: ReadonlyArray<{ readonly heading?: string; readonly text: string }>
  readonly clamp: boolean
}) {
  const [unfolded, setUnfolded] = useState(false)
  const unfold = useCallback(() => setUnfolded(true), [])
  const shown = unfolded ? parts : parts.slice(0, 1)
  return (
    <div className="mt-1 flex flex-col gap-2 rounded-2xl p-3 shadow-hairline">
      <p className="text-[17px] leading-[22px] font-bold text-fg text-pretty [overflow-wrap:anywhere]">{title}</p>
      {shown.map((part, index) => (
        // Sections are positional; the index is their identity.
        // oxlint-disable-next-line react/no-array-index-key
        <section key={index} className="flex flex-col gap-1">
          {part.heading === undefined ?
            null :
            <h4 className="text-[15px] leading-5 font-semibold text-fg text-pretty">{part.heading}</h4>}
          <p
            className={cn(
              "text-[15px] leading-5 whitespace-pre-wrap text-fg [overflow-wrap:anywhere]",
              !unfolded && (clamp ? "line-clamp-2" : "line-clamp-4")
            )}
          >
            {part.text}
          </p>
        </section>
      ))}
      {unfolded ? null : <button type="button" onClick={unfold} className={LINK}>Read the whole article</button>}
    </div>
  )
}

function VideoIdea({ hook, beats, length, clamp }: {
  readonly hook: string
  readonly beats: ReadonlyArray<string>
  readonly length: string | undefined
  readonly clamp: boolean
}) {
  return (
    <div className="mt-1 flex flex-col gap-2 rounded-2xl p-3 shadow-hairline">
      <Label icon={VIDEO_ICON}>
        {length === undefined ? "Video idea" : `Video idea, ${length}`}
      </Label>
      <p className="text-[15px] leading-5 font-semibold text-fg text-pretty">{hook}</p>
      <ol className="flex list-decimal flex-col gap-1 ps-5 text-[14px] leading-5 text-fg marker:text-fg-muted">
        {(clamp ? beats.slice(0, 3) : beats).map((beat, index) => (
          // Beats are positional; the index is their identity.
          // oxlint-disable-next-line react/no-array-index-key
          <li key={index} className="text-pretty">{beat}</li>
        ))}
      </ol>
      {clamp && beats.length > 3 ?
        <p className="text-[13px] leading-[18px] text-fg-muted">and {beats.length - 3} more beats</p> :
        null}
    </div>
  )
}

function Brief({ brief }: { readonly brief: string }) {
  return (
    <div className="mt-1 flex flex-col gap-1 rounded-2xl p-3 shadow-hairline">
      <Label icon={IMAGE_ICON}>Image to make</Label>
      <p className="text-[14px] leading-5 whitespace-pre-wrap text-fg text-pretty">{brief}</p>
    </div>
  )
}

/** One draft drawn for its kind. */
function Drawn({ draft, account, images, quoted, clamp }: {
  readonly draft: Draft
  readonly account: AccountRef
  readonly images: ReadonlyArray<PreviewImage>
  readonly quoted: PostCardData | null
  readonly clamp: boolean
}) {
  const [now] = useState(() => new Date())
  switch (draft.kind) {
    case "reply":
    case "mentionReply":
      return (
        <div className="flex flex-col gap-1">
          <DraftText text={draft.angle} clamp={clamp} />
          {draft.text === undefined ? null : (
            <div className="mt-2 flex flex-col gap-1">
              <Label>Ready reply</Label>
              <DraftText text={draft.text} clamp={clamp} />
            </div>
          )}
        </div>
      )
    case "post":
    case "quote":
      return (
        <AsPost account={account} rail={false}>
          <DraftText text={draft.text} clamp={clamp} />
          <Images images={images} clamp={clamp} />
          {draft.kind === "quote" && quoted !== null ?
            (
              <div className="mt-2">
                <QuotedPost post={quoted.post} author={quoted.author} now={now} small={images.length > 0} />
              </div>
            ) :
            null}
        </AsPost>
      )
    case "thread":
      return <Thread account={account} parts={draft.parts} clamp={clamp} />
    case "article":
      return (
        <AsPost account={account} rail={false}>
          <Article title={draft.title} parts={draft.parts} clamp={clamp} />
        </AsPost>
      )
    case "videoIdea":
      return (
        <AsPost account={account} rail={false}>
          <VideoIdea hook={draft.hook} beats={draft.beats} length={draft.length} clamp={clamp} />
        </AsPost>
      )
    case "visual":
      return (
        <AsPost account={account} rail={false}>
          {draft.caption === undefined ? null : <DraftText text={draft.caption} clamp={clamp} />}
          <Images images={images} clamp={clamp} />
          <Brief brief={draft.brief} />
        </AsPost>
      )
  }
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface DraftPreviewProps {
  readonly kind: SuggestionKind
  /** Who will post it: the user's account, with its captured name, image and check. */
  readonly account: AccountRef
  /** The author's draft. */
  readonly draft: Draft
  /** The owner's version; with it, a control switches between it (first) and the author's. */
  readonly yourDraft?: Draft | null
  readonly images?: ReadonlyArray<PreviewImage>
  /** A quote's post, embedded under its text. */
  readonly quoted?: PostCardData | null
  /** For lists at a glance and sheets: long texts cut short. */
  readonly clamp?: boolean
  readonly className?: string
}

/**
 * A draft as it will look on X, drawn for its kind: a post or quote as a post (a quote's post embedded); a thread's
 * posts on the rail, folded past two; an article's title and sections; a video idea's hook and numbered beats; a
 * visual's caption, images and the brief of what to make; a reply's angle and ready reply. With the owner's version,
 * "Yours" and "Agent's" switch between the two, the owner's first. Nothing links out: it previews what the owner posts
 * by hand.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function DraftPreview({
  kind,
  account,
  draft,
  yourDraft = null,
  images = NONE,
  quoted = null,
  clamp = false,
  className
}: DraftPreviewProps) {
  const [showing, setShowing] = useState<"yours" | "agents">("yours")
  const pick = useCallback((value: string | null) => {
    if (value === "yours" || value === "agents") setShowing(value)
  }, [])
  const shown = yourDraft !== null && showing === "yours" ? yourDraft : draft

  return (
    <div data-slot="draft-preview" data-kind={kind} className={cn("flex flex-col gap-2", className)}>
      {yourDraft === null ?
        null :
        (
          <SegmentedControl size="sm" value={showing} onValueChange={pick} aria-label="Which version" className="w-fit">
            <SegmentedControlItem value="yours" className="px-2.5 text-[12px]">Yours</SegmentedControlItem>
            <SegmentedControlItem value="agents" className="px-2.5 text-[12px]">Agent's</SegmentedControlItem>
          </SegmentedControl>
        )}
      <Drawn draft={shown} account={account} images={images} quoted={quoted} clamp={clamp} />
    </div>
  )
}
