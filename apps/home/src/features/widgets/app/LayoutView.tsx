/**
 * Home draws signed blocks with the UI kit. Provider values never become URLs, markup or styles.
 * @stability unstable
 * @since 0.0.1
 */
import type { Layout, Snapshot } from "@envoyos/sdk/Widgets"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ActivityIcon,
  CheckIcon,
  ChevronRight,
  ClockIcon,
  HeartIcon,
  MailIcon,
  MusicIcon,
  NotebookIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  StarIcon
} from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Meter } from "@envoyos/ui/meter"
import { Progress } from "@envoyos/ui/progress"
import { Slider } from "@envoyos/ui/slider"
import { Sparkline } from "@envoyos/ui/sparkline"
import { Switch } from "@envoyos/ui/switch"
import { type ReactNode, useState } from "react"

type Tile = Layout[number]
type Scalar = string | boolean | number

interface Props {
  layout: Layout
  size: string
  origin?: string | undefined
  values?: typeof Snapshot.Type["values"] | undefined
  onAction?: ((action: string, value: Scalar) => void) | undefined
  active?: boolean
}

const symbols = {
  activity: ActivityIcon,
  clock: ClockIcon,
  heart: HeartIcon,
  mail: MailIcon,
  music: MusicIcon,
  notebook: NotebookIcon,
  star: StarIcon,
  sparkles: SparklesIcon
}

const groups = {
  stack: "flex flex-col gap-2",
  row: "flex items-center gap-2",
  grid: "grid grid-cols-2 items-center gap-2",
  overlay: "grid items-center [&>*]:col-start-1 [&>*]:row-start-1"
}

function Slides({ images, label }: { images: ReadonlyArray<string>; label: string }) {
  const [page, setPage] = useState(0)
  const index = page % images.length

  return (
    <div className="relative overflow-hidden rounded-lg">
      <img
        src={images[index]}
        className="aspect-video w-full object-cover"
        alt={label + " " + (index + 1) + " of " + images.length}
      />
      {images.length > 1 && (
        <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-panel/95 text-ink shadow-card">
          <IconButton aria-label="Previous image" onClick={() => setPage((index + images.length - 1) % images.length)}>
            <ChevronRight className="rotate-180" size={14} />
          </IconButton>
          <span aria-hidden className="text-[11px] tabular-nums">{index + 1}/{images.length}</span>
          <IconButton aria-label="Next image" onClick={() => setPage(index + 1)}>
            <ChevronRight size={14} />
          </IconButton>
        </div>
      )}
    </div>
  )
}

function Entry({ label, send }: { label: string; send: ((value: Scalar) => void) | undefined }) {
  const [draft, setDraft] = useState("")

  function submit() {
    const value = draft.trim()

    if (!send || !value) return
    send(value)
    setDraft("")
  }

  return (
    <div className="flex items-center gap-1">
      <Input
        aria-label={label}
        maxLength={1024}
        disabled={!send}
        value={draft}
        placeholder={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) submit()
        }}
      />
      <IconButton aria-label={"Submit " + label} disabled={!send || !draft.trim()} onClick={submit}>
        <CheckIcon size={15} />
      </IconButton>
    </div>
  )
}

function inlineMarkdown(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : part.startsWith("`") && part.endsWith("`")
      ? <code key={index}>{part.slice(1, -1)}</code>
      : part
  )
}

function content(block: Tile, props: Props, children: () => ReactNode) {
  const { values, onAction, active = true, origin } = props
  const { kind, text = "", caption, action, path } = block
  const fromProvider = values?.[block.id]
  const label = text || caption || block.id
  const value = typeof fromProvider === "number" ? fromProvider : block.value ?? 0
  const percent = Math.max(0, Math.min(100, value))
  const points = typeof fromProvider === "object" ? fromProvider : block.points ?? []
  const checked = typeof fromProvider === "boolean" ? fromProvider : value > 0
  const send = action && active && onAction ? (input: Scalar) => onAction(action, input) : undefined
  const href = origin && path ? new URL(path, origin).href : undefined

  switch (kind) {
    case "stack":
    case "row":
    case "grid":
    case "overlay":
      return <div className={groups[kind]}>{children()}</div>
    case "spacer":
      return null
    case "text":
    case "markdown": {
      const body = typeof fromProvider === "string" || typeof fromProvider === "number" ? String(fromProvider) : text
      return (
        <div className="whitespace-pre-line [overflow-wrap:anywhere]">
          {kind === "markdown" ? inlineMarkdown(body) : body}
          {caption && <div className="text-xs opacity-70">{caption}</div>}
        </div>
      )
    }
    case "icon": {
      const Icon = Object.hasOwn(symbols, text) ? symbols[text as keyof typeof symbols] : ActivityIcon
      return <Icon size={18} aria-label={label} />
    }
    case "image":
    case "avatar":
    case "artwork":
      return block.src
        ? (
          <img
            src={block.src}
            alt={text}
            loading="lazy"
            className={kind === "avatar"
              ? "size-9 rounded-full object-cover"
              : kind === "artwork"
              ? "aspect-square w-full rounded-xl object-cover"
              : "max-h-40 w-full rounded-lg object-cover"}
          />
        )
        : <span className="grid size-9 place-items-center rounded-full bg-field-2">{label.slice(0, 2)}</span>
    case "carousel":
      return block.images?.length ? <Slides images={block.images} label={label} /> : null
    case "chart":
      return <Sparkline points={points} />
    case "heatmap": {
      const max = Math.max(1, ...points)
      return (
        <div className="grid grid-cols-12 gap-1" role="img" aria-label={label + " " + points.join(", ")}>
          {points.map((point, i) => (
            <span
              key={i}
              className="aspect-square rounded-[2px] bg-accent-solid"
              style={{ opacity: .13 + .87 * Math.max(0, point / max) }}
            />
          ))}
        </div>
      )
    }
    case "gauge":
      return <Meter label={label} value={percent} />
    case "progress":
      return <Progress label={label} value={percent} />
    case "ring":
      return (
        <div className="flex items-center gap-2">
          <svg
            viewBox="0 0 40 40"
            className="size-12 shrink-0 -rotate-90 text-accent"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            aria-hidden="true"
          >
            <circle cx="20" cy="20" r="17" opacity=".16" />
            <circle cx="20" cy="20" r="17" pathLength="100" strokeDasharray={percent + " 100"} strokeLinecap="round" />
          </svg>
          <div className="text-xs">
            {label}
            <div className="font-medium tabular-nums">{Math.round(percent)}%</div>
          </div>
        </div>
      )
    case "toggle":
    case "checkbox":
      return (
        <div className="flex items-center justify-between gap-2 rounded-lg px-1 py-1.5 text-xs transition-colors focus-within:bg-current/5 has-enabled:hover:bg-current/5">
          <span>{label}</span>
          {kind === "checkbox"
            ? <Checkbox aria-label={label} checked={checked} disabled={!send} onCheckedChange={(v) => send?.(v)} />
            : <Switch aria-label={label} checked={checked} disabled={!send} onCheckedChange={(v) => send?.(v)} />}
        </div>
      )
    case "slider":
      return (
        <Slider
          key={percent}
          thumbLabels={[label]}
          defaultValue={percent}
          min={0}
          max={100}
          disabled={!send}
          onValueCommit={(v) => send?.(Number(v))}
        />
      )
    case "input":
      return <Entry label={label} send={send} />
    case "playback":
      return (
        <Button size="sm" variant="secondary" disabled={!send} onClick={() => send?.(!checked)}>
          {checked ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
          {checked ? "Pause" : "Play"} {label}
        </Button>
      )
    case "button":
      return href
        ? (
          <a
            className="inline-flex min-h-6 items-center rounded-md font-medium text-accent hover:underline"
            href={href}
          >
            {label}
          </a>
        )
        : <Button size="sm" variant="secondary" disabled={!send} onClick={() => send?.(true)}>{label}</Button>
  }
}

/** @internal */
export function LayoutView(props: Props) {
  function draw(parent?: string): ReactNode {
    return props.layout.map((block) => {
      if (block.parent !== parent || (block.show && !block.show.some((size) => size === props.size))) return null
      const body = content(block, props, () => draw(block.id))
      const link = props.origin && block.path &&
        ["text", "markdown", "icon", "image", "avatar", "artwork"].includes(block.kind)

      return (
        <div key={block.id} className={block.kind === "spacer" ? "min-h-1 flex-1" : "min-w-0"}>
          {link
            ? (
              <a
                href={new URL(block.path!, props.origin).href}
                className="block rounded-lg hover:text-accent hover:underline"
              >
                {body}
              </a>
            )
            : body}
        </div>
      )
    })
  }

  return <div className="flex min-w-0 flex-col gap-2 text-[13px] wrap-anywhere">{draw()}</div>
}
