import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"

import type { MediaId } from "../../domain/Ids.ts"
import { type Draft, sameDraft } from "../../domain/suggestions/Draft.ts"
import type { SuggestionKind } from "../../domain/suggestions/Kinds.ts"
import { postLength, PREMIUM_POST_LIMIT } from "../../domain/text/PostLength.ts"

import { Button } from "@envoyos/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { cn } from "@envoyos/ui/lib/cn"
import {
  AddButton,
  Count,
  EditorKeys,
  Field,
  type Keyed,
  ListField,
  TextField,
  useKeyedList
} from "./editor-fields.tsx"
import { type EditorImages, ImagesField } from "./editor-images.tsx"

/** What tide keeps of each field: the server refuses longer. */
const MAX = { angle: 280, title: 300, heading: 200, body: 25_000 } as const
const MAX_MORE = { hook: 280, beat: 500, length: 40, brief: 2000 } as const

type Of<K extends Draft["kind"]> = Extract<Draft, { readonly kind: K }>

/** A draft's images, left out when there are none. */
const withImages = (media: ReadonlyArray<MediaId> | undefined): { readonly media?: ReadonlyArray<MediaId> } =>
  media === undefined || media.length === 0 ? {} : { media }

/** A required text, trimmed; `null` when empty. */
const required = (value: string): string | null => value.trim() === "" ? null : value.trim()
/** An optional text, trimmed: the key and its value, or nothing when empty. */
const optional = <K extends string>(key: K, value: string): { [P in K]?: string } =>
  (value.trim() === "" ? {} : { [key]: value.trim() }) as { [P in K]?: string }

interface FrameProps {
  /** The draft the fields make; `null` while a required field is empty. */
  readonly next: Draft | null
  readonly draft: Draft
  readonly onSave: (draft: Draft) => unknown
  readonly onCancel: () => void
  readonly children: ReactNode
  readonly counter?: ReactNode
}

/** The fields' box: Esc cancels and ⌘↩ saves from any field; Save waits for a change with nothing required empty. */
function Frame({ next, draft, onSave, onCancel, children, counter }: FrameProps) {
  const box = useRef<HTMLFieldSetElement>(null)
  const ready = next !== null && !sameDraft(next, draft)

  // The first field takes focus as the editor opens, so typing starts at once.
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input, textarea")?.focus()
  }, [])

  const save = useCallback(() => {
    if (ready) onSave(next)
  }, [next, onSave, ready])
  const keys = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
      return
    }
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      save()
    }
  }, [onCancel, save])

  return (
    <EditorKeys value={keys}>
      <fieldset ref={box} className={cn("flex min-w-0 flex-col", counter ? "gap-2" : "gap-4")}>
        <legend className="sr-only">Edit the draft</legend>
        {children}
        <div className="flex flex-wrap items-center gap-2">
          {counter ?
            <div className="me-auto">{counter}</div> :
            (
              <p className="min-w-0 flex-1 text-[13px] leading-[18px] text-fg-subtle">
                Your agent sees what you change. <span className="pointer-coarse:hidden">⌘↩ saves, Esc cancels.</span>
              </p>
            )}
          <div className="ms-auto flex gap-2">
            <Button variant="ghost" shape="pill" size="sm" onClick={onCancel}>Cancel</Button>
            <Button variant="primary" shape="pill" size="sm" disabled={!ready} onClick={save}>Save</Button>
          </div>
        </div>
      </fieldset>
    </EditorKeys>
  )
}

type FormProps<D extends Draft> = Omit<FrameProps, "next" | "children" | "draft"> & {
  readonly draft: D
  readonly limit: number
}

/** A form for a kind that holds images. */
type WithImages = { readonly images?: EditorImages | undefined }

/** What a list item needs from its list: where it sits and how to change, move or remove it by its key. */
interface ItemProps<A> {
  readonly item: Keyed<A>
  readonly index: number
  readonly total: number
  readonly least: number
  readonly onChange: (key: number, value: A) => void
  readonly onMove: (key: number, by: -1 | 1) => void
  readonly onRemove: (key: number) => void
}

function ReplyForm({ draft, limit, ...frame }: FormProps<Of<"reply"> | Of<"mentionReply">>) {
  const [showReply, setShowReply] = useState(draft.text !== undefined)
  const reveal = useCallback(() => setShowReply(true), [])
  const [angle, setAngle] = useState(draft.angle)
  const [text, setText] = useState(draft.text ?? "")
  const next = useMemo(() => {
    const kept = required(angle)
    return kept === null ? null : { kind: draft.kind, angle: kept, ...optional("text", text) }
  }, [angle, draft.kind, text])
  const counter = useMemo(() => <Count length={postLength(angle)} limit={MAX.angle} />, [angle])
  return (
    <Frame next={next} draft={draft} counter={counter} {...frame}>
      <TextField label="Reply idea" value={angle} onChange={setAngle} maxLength={MAX.angle} lines="inline" />
      {showReply ?
        (
          <Field label="Ready reply" length={postLength(text)} limit={limit}>
            <TextField
              focusOnMount={draft.text === undefined}
              label="Ready reply"
              value={text}
              onChange={setText}
              maxLength={PREMIUM_POST_LIMIT}
              lines="inline"
            />
          </Field>
        ) :
        (
          <button
            type="button"
            onClick={reveal}
            className="w-fit rounded-sm text-[13px] font-medium text-accent-700 outline-none focus-ring hover:underline"
          >
            Add a ready reply
          </button>
        )}
    </Frame>
  )
}

function TextForm({ draft, limit, images, ...frame }: FormProps<Of<"post"> | Of<"quote">> & WithImages) {
  const [text, setText] = useState(draft.text)
  const [media, setMedia] = useState(draft.media)
  const next = useMemo(() => {
    const kept = required(text)
    if (kept === null) return null
    return draft.kind === "post" ? { kind: "post" as const, text: kept, ...withImages(media) } : {
      kind: "quote" as const,
      text: kept,
      ...withImages(media)
    }
  }, [draft.kind, media, text])
  const label = draft.kind === "quote" ? "Your take" : "Post"
  const counter = useMemo(() => <Count length={postLength(text)} limit={limit} />, [text, limit])
  return (
    <Frame next={next} draft={draft} counter={counter} {...frame}>
      <TextField
        label={label}
        value={text}
        onChange={setText}
        lines="inline"
        maxLength={PREMIUM_POST_LIMIT}
      />
      {images === undefined ? null : <ImagesField media={media} images={images} part={0} onChange={setMedia} />}
    </Frame>
  )
}

type ThreadPart = Of<"thread">["parts"][number]

function ThreadPost(
  { item, index, total, least, limit, saved, images, onChange, onMove, onRemove }:
    & ItemProps<ThreadPart>
    & WithImages
    & {
      readonly limit: number
      /** How many posts the saved thread has: an upload lands on the same post there, else on its last. */
      readonly saved: number
    }
) {
  const change = useCallback((text: string) => onChange(item.key, { ...item.value, text }), [item, onChange])
  const changeMedia = useCallback((media: ReadonlyArray<MediaId>) => {
    const { media: _, ...rest } = item.value
    onChange(item.key, { ...rest, ...withImages(media) })
  }, [item, onChange])
  const label = `Post ${index + 1} of ${total}`
  return (
    <ListField
      label={label}
      name={`post ${index + 1}`}
      itemKey={item.key}
      index={index}
      total={total}
      least={least}
      length={postLength(item.value.text)}
      limit={limit}
      onMove={onMove}
      onRemove={onRemove}
    >
      <TextField label={label} value={item.value.text} onChange={change} maxLength={PREMIUM_POST_LIMIT} lines="few" />
      {images === undefined ? null : (
        <ImagesField
          media={item.value.media}
          images={images}
          part={Math.min(index, saved - 1)}
          onChange={changeMedia}
        />
      )}
    </ListField>
  )
}

const EMPTY_PART: ThreadPart = { text: "" }

function ThreadForm({ draft, limit, images, ...frame }: FormProps<Of<"thread">> & WithImages) {
  const list = useKeyedList(draft.parts, 2, 25)
  const next = useMemo(() => {
    // Each part keeps its media as it moves.
    const parts = list.items.map(({ value }) => ({ ...value, text: value.text.trim() }))
    return parts.some((part) => part.text === "") ? null : { kind: "thread" as const, parts }
  }, [list.items])
  const { add } = list
  const addPart = useCallback(() => add(EMPTY_PART), [add])
  return (
    <Frame next={next} draft={draft} {...frame}>
      <ol className="flex flex-col gap-4">
        {list.items.map((item, index) => (
          <ThreadPost
            key={item.key}
            item={item}
            index={index}
            total={list.items.length}
            least={list.least}
            limit={limit}
            saved={draft.parts.length}
            images={images}
            onChange={list.change}
            onMove={list.move}
            onRemove={list.remove}
          />
        ))}
      </ol>
      <AddButton label="Add post" disabled={list.full} onAdd={addPart} />
    </Frame>
  )
}

interface Section {
  readonly heading: string
  readonly text: string
}

const EMPTY_SECTION: Section = { heading: "", text: "" }

function ArticleSection({ item, index, total, least, onChange, onMove, onRemove }: ItemProps<Section>) {
  const heading = useCallback((value: string) => onChange(item.key, { ...item.value, heading: value }), [
    item,
    onChange
  ])
  const text = useCallback((value: string) => onChange(item.key, { ...item.value, text: value }), [item, onChange])
  const label = `Section ${index + 1}`
  return (
    <ListField
      label={label}
      name={`section ${index + 1}`}
      itemKey={item.key}
      index={index}
      total={total}
      least={least}
      onMove={onMove}
      onRemove={onRemove}
    >
      <TextField
        label={`${label} heading`}
        value={item.value.heading}
        onChange={heading}
        maxLength={MAX.heading}
        lines="one"
        optional
      />
      <TextField label={label} value={item.value.text} onChange={text} maxLength={MAX.body} />
    </ListField>
  )
}

function ArticleForm({ draft, ...frame }: FormProps<Of<"article">>) {
  const [title, setTitle] = useState(draft.title)
  const [sections] = useState(() => draft.parts.map((part) => ({ heading: part.heading ?? "", text: part.text })))
  const list = useKeyedList(sections, 1, 100)
  const next = useMemo(() => {
    const kept = required(title)
    const parts = list.items.map(({ value }) => ({ ...optional("heading", value.heading), text: value.text.trim() }))
    return kept === null || parts.some((part) => part.text === "")
      ? null
      : { kind: "article" as const, title: kept, parts }
  }, [list.items, title])
  const { add } = list
  const addSection = useCallback(() => add(EMPTY_SECTION), [add])
  return (
    <Frame next={next} draft={draft} {...frame}>
      <Field label="Title" length={[...title].length} limit={MAX.title}>
        <TextField label="Title" value={title} onChange={setTitle} maxLength={MAX.title} lines="one" />
      </Field>
      <ol className="flex flex-col gap-5">
        {list.items.map((item, index) => (
          <ArticleSection
            key={item.key}
            item={item}
            index={index}
            total={list.items.length}
            least={list.least}
            onChange={list.change}
            onMove={list.move}
            onRemove={list.remove}
          />
        ))}
      </ol>
      <AddButton label="Add section" disabled={list.full} onAdd={addSection} />
    </Frame>
  )
}

function Beat({ item, index, total, least, onChange, onMove, onRemove }: ItemProps<string>) {
  const change = useCallback((value: string) => onChange(item.key, value), [item.key, onChange])
  const label = `Beat ${index + 1}`
  return (
    <ListField
      label={label}
      name={`beat ${index + 1}`}
      itemKey={item.key}
      index={index}
      total={total}
      least={least}
      onMove={onMove}
      onRemove={onRemove}
    >
      <TextField label={label} value={item.value} onChange={change} maxLength={MAX_MORE.beat} lines="one" />
    </ListField>
  )
}

function VideoForm({ draft, ...frame }: FormProps<Of<"videoIdea">>) {
  const [hook, setHook] = useState(draft.hook)
  const [length, setLength] = useState(draft.length ?? "")
  const list = useKeyedList(draft.beats, 1, 20)
  const next = useMemo(() => {
    const kept = required(hook)
    const beats = list.items.map(({ value }) => value.trim())
    return kept === null || beats.some((beat) => beat === "")
      ? null
      : { kind: "videoIdea" as const, hook: kept, beats, ...optional("length", length) }
  }, [hook, length, list.items])
  const { add } = list
  const addBeat = useCallback(() => add(""), [add])
  return (
    <Frame next={next} draft={draft} {...frame}>
      <Field label="Hook" length={postLength(hook)} limit={MAX_MORE.hook}>
        <TextField label="Hook" value={hook} onChange={setHook} maxLength={MAX_MORE.hook} lines="few" />
      </Field>
      <ol className="flex flex-col gap-3">
        {list.items.map((item, index) => (
          <Beat
            key={item.key}
            item={item}
            index={index}
            total={list.items.length}
            least={list.least}
            onChange={list.change}
            onMove={list.move}
            onRemove={list.remove}
          />
        ))}
      </ol>
      <AddButton label="Add beat" disabled={list.full} onAdd={addBeat} />
      <Field label="Length">
        <TextField
          label="Length"
          value={length}
          onChange={setLength}
          maxLength={MAX_MORE.length}
          lines="one"
          optional
        />
      </Field>
    </Frame>
  )
}

function VisualForm({ draft, limit, images, ...frame }: FormProps<Of<"visual">> & WithImages) {
  const [brief, setBrief] = useState(draft.brief)
  const [caption, setCaption] = useState(draft.caption ?? "")
  const [media, setMedia] = useState(draft.media)
  const next = useMemo(() => {
    const kept = required(brief)
    return kept === null ? null : {
      kind: "visual" as const,
      brief: kept,
      ...optional("caption", caption),
      ...withImages(media)
    }
  }, [brief, caption, media])
  return (
    <Frame next={next} draft={draft} {...frame}>
      <Field label="Image to make">
        <TextField label="Image to make" value={brief} onChange={setBrief} maxLength={MAX_MORE.brief} />
      </Field>
      <Field label="Caption" length={postLength(caption)} limit={limit}>
        <TextField
          label="Caption"
          value={caption}
          onChange={setCaption}
          maxLength={PREMIUM_POST_LIMIT}
          lines="few"
          optional
        />
      </Field>
      {images === undefined ? null : <ImagesField media={media} images={images} part={0} onChange={setMedia} />}
    </Frame>
  )
}

function Form({ draft, images, ...props }: Omit<FormProps<Draft>, "draft"> & WithImages & { readonly draft: Draft }) {
  switch (draft.kind) {
    case "reply":
    case "mentionReply":
      return <ReplyForm draft={draft} {...props} />
    case "post":
    case "quote":
      return <TextForm draft={draft} images={images} {...props} />
    case "thread":
      return <ThreadForm draft={draft} images={images} {...props} />
    case "article":
      return <ArticleForm draft={draft} {...props} />
    case "videoIdea":
      return <VideoForm draft={draft} {...props} />
    case "visual":
      return <VisualForm draft={draft} images={images} {...props} />
  }
}

const TITLES: Readonly<Record<SuggestionKind, string>> = {
  reply: "Edit the reply",
  mentionReply: "Edit the reply",
  quote: "Edit the quote",
  post: "Edit the post",
  thread: "Edit the thread",
  article: "Edit the article",
  videoIdea: "Edit the video idea",
  visual: "Edit the visual"
}

/**
 * Where each kind is edited: short ones in place, long ones in a dialog.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const editsInline = (kind: SuggestionKind): boolean =>
  kind === "reply" || kind === "mentionReply" || kind === "quote" || kind === "post"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface SuggestionEditorProps {
  readonly kind: SuggestionKind
  /** The effective draft: the owner's version where there is one. */
  readonly draft: Draft
  /** The longest post the account can make (280 without Premium). */
  readonly limit: number
  /** Saves the owner's version: every text trimmed, nothing required empty. */
  readonly onSave: (draft: Draft) => unknown
  readonly onCancel: () => void
  /** `inline` for reply, mention reply, quote and post; `dialog` for thread, article, video idea and visual. */
  readonly presentation?: "inline" | "dialog"
  /** Adds and removes images on a post, a quote, a visual or a thread's posts; without it, images stay as they are. */
  readonly images?: EditorImages | undefined
  readonly className?: string
}

/**
 * The owner's own version of a suggestion, with the fields of its kind: a reply's angle and ready reply; a post's or
 * quote's text; a thread's 2 to 25 posts, an article's title and sections, a video idea's hook and beats (each list
 * added to, removed from and reordered, every item keeping its key as it moves); a visual's brief and caption. Texts
 * are counted against X's limit for the account; images are added and removed with `images`, else kept as they are.
 * Save keeps it beside the author's draft (the agent learns from the difference); ⌘↩ saves and Esc cancels. In place,
 * or in a dialog (a sheet on phones).
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SuggestionEditor(
  { kind, draft, limit, onSave, onCancel, presentation = "inline", images, className }: SuggestionEditorProps
) {
  const form = <Form draft={draft} limit={limit} images={images} onSave={onSave} onCancel={onCancel} />
  const close = useCallback((open: boolean) => {
    if (!open) onCancel()
  }, [onCancel])

  if (presentation === "inline") {
    return (
      <div
        data-slot="suggestion-editor"
        className={cn("min-w-0", className)}
      >
        {form}
      </div>
    )
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent className="w-[min(640px,calc(100%-2rem))]">
        <DialogHeader className="items-start px-6 pt-6 pb-2 text-start">
          <DialogTitle>{TITLES[kind]}</DialogTitle>
          <DialogDescription className="text-[14px] leading-5">
            Your version is kept beside your agent's.
          </DialogDescription>
        </DialogHeader>
        <div data-slot="suggestion-editor" className={cn("min-h-0 overflow-y-auto px-6 pt-2 pb-6", className)}>
          {form}
        </div>
      </DialogContent>
    </Dialog>
  )
}
