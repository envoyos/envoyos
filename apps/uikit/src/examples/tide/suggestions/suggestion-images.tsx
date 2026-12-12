import { type ChangeEvent, type ClipboardEvent, type DragEvent, useCallback, useEffect, useRef, useState } from "react"

import { ImagePlusIcon, RotateCwIcon, XIcon } from "lucide-react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import type { MediaId } from "../../domain/Ids.ts"

import { useHaptics } from "@envoyos/ui/haptics"
import { cn } from "@envoyos/ui/lib/cn"
import { ease } from "@envoyos/ui/lib/motion"
import { Progress } from "@envoyos/ui/progress"

/**
 * An image attached to a draft: its id in tide and a URL to show it, empty while that URL loads (its tile waits).
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface DraftImage {
  readonly id: MediaId
  readonly url: string
}

/**
 * Sends a file to tide, telling how far it got (0 to 1), and gives back the stored image.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export type UploadImage = (file: File, onProgress: (fraction: number) => void) => Promise<DraftImage>

interface Pending {
  readonly key: string
  readonly file: File
  readonly preview: string
  readonly progress: number
  readonly failed: boolean
}

/** X takes up to four images on a post. */
const LIMIT = 4
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif"

const TILE = {
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9 }
}
const STILL = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
const TRANSITION = { duration: 0.2, ease: ease.quickOut }

function RemoveButton<A extends string>(
  { value, onRemove }: { readonly value: A; readonly onRemove: (value: A) => void }
) {
  const press = useCallback(() => onRemove(value), [onRemove, value])
  return (
    <button
      type="button"
      aria-label="Remove image"
      onClick={press}
      className="absolute end-1 top-1 grid size-6 place-items-center rounded-full bg-black/65 text-white transition-[background-color,scale] duration-150 outline-none hover:bg-black/80 focus-visible:shadow-[0_0_0_2px_#fff] active:scale-90 pointer-coarse:before:absolute pointer-coarse:before:-inset-2"
    >
      <XIcon aria-hidden="true" className="size-3.5" />
    </button>
  )
}

function RetryButton({ item, onRetry }: { readonly item: Pending; readonly onRetry: (item: Pending) => void }) {
  const press = useCallback(() => onRetry(item), [item, onRetry])
  return (
    <button
      type="button"
      aria-label="Upload again"
      onClick={press}
      className="absolute inset-0 grid place-items-center bg-black/45 text-white outline-none focus-visible:shadow-[inset_0_0_0_2px_#fff]"
    >
      <RotateCwIcon aria-hidden="true" className="size-4" />
    </button>
  )
}

const imagesIn = (files: Iterable<File>) => [...files].filter((file) => ACCEPT.split(",").includes(file.type))

/**
 * A draft's images: drop them on it, paste them, or pick them, up to four. Each new one uploads through `upload`
 * with its progress under it; one that fails can be tried again or removed.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function SuggestionImages({
  images,
  onChange,
  upload,
  className
}: {
  readonly images: ReadonlyArray<DraftImage>
  readonly onChange: (images: ReadonlyArray<DraftImage>) => void
  readonly upload: UploadImage
  readonly className?: string
}) {
  const haptic = useHaptics()
  const reduced = useReducedMotion() ?? false
  const picker = useRef<HTMLInputElement>(null)
  const latest = useRef(images)
  useEffect(() => {
    latest.current = images
  }, [images])
  const [pending, setPending] = useState<ReadonlyArray<Pending>>([])
  const [over, setOver] = useState(false)
  const room = LIMIT - images.length - pending.length

  // Previews still uploading are let go on unmount; each other one is when its upload settles.
  const open = useRef(pending)
  useEffect(() => {
    open.current = pending
  }, [pending])
  useEffect(() => () => {
    for (const item of open.current) {
      URL.revokeObjectURL(item.preview)
    }
  }, [])

  const send = useCallback((item: Pending) => {
    const patch = (change: Partial<Pending>) =>
      setPending((current) => current.map((entry) => entry.key === item.key ? { ...entry, ...change } : entry))
    patch({ progress: 0, failed: false })
    upload(item.file, (fraction) => patch({ progress: fraction })).then(
      (image) => {
        setPending((current) => current.filter((entry) => entry.key !== item.key))
        URL.revokeObjectURL(item.preview)
        onChange([...latest.current, image])
        haptic("success")
      },
      () => {
        patch({ failed: true })
        haptic("error")
      }
    )
  }, [haptic, onChange, upload])

  const add = useCallback((files: ReadonlyArray<File>) => {
    const fresh = files.slice(0, Math.max(0, room)).map((file) => ({
      key: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      progress: 0,
      failed: false
    }))
    if (fresh.length === 0) {
      return
    }
    setPending((current) => [...current, ...fresh])
    fresh.forEach(send)
  }, [room, send])

  const pick = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    add(imagesIn(event.target.files ?? []))
    event.target.value = ""
  }, [add])
  const drop = useCallback((event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    add(imagesIn(event.dataTransfer.files))
  }, [add])
  const paste = useCallback((event: ClipboardEvent) => {
    const files = imagesIn(event.clipboardData.files)
    if (files.length > 0) {
      event.preventDefault()
      add(files)
    }
  }, [add])
  const dragOver = useCallback((event: DragEvent) => {
    if (event.dataTransfer.types.includes("Files")) {
      event.preventDefault()
      setOver(true)
    }
  }, [])
  const dragLeave = useCallback(() => setOver(false), [])
  const choose = useCallback(() => picker.current?.click(), [])
  const remove = useCallback((id: MediaId) => onChange(latest.current.filter((image) => image.id !== id)), [onChange])
  const discard = useCallback((key: string) => {
    setPending((current) => {
      const item = current.find((entry) => entry.key === key)
      if (item !== undefined) {
        URL.revokeObjectURL(item.preview)
      }
      return current.filter((entry) => entry.key !== key)
    })
  }, [])

  const motionProps = { ...(reduced ? STILL : TILE), transition: TRANSITION }
  const tile =
    "relative size-[72px] shrink-0 overflow-hidden rounded-lg bg-bg-3 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"

  return (
    // Drops and pastes land anywhere on the draft's images row; the pick button is the keyboard's way in.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      onDragOver={dragOver}
      onDragLeave={dragLeave}
      onDrop={drop}
      onPaste={paste}
      data-over={over || undefined}
      className={cn(
        "flex flex-wrap gap-2 rounded-xl p-1 transition-[background-color,box-shadow] duration-150 data-over:bg-accent-50 data-over:shadow-[inset_0_0_0_1.5px_var(--color-accent)]",
        className
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {images.map((image) => (
          <motion.div key={image.id} {...motionProps} className={tile}>
            <img src={image.url} alt="" className="size-full object-cover" />
            <RemoveButton value={image.id} onRemove={remove} />
          </motion.div>
        ))}
        {pending.map((item) => (
          <motion.div key={item.key} {...motionProps} className={tile}>
            <img src={item.preview} alt="" className={cn("size-full object-cover", "opacity-60")} />
            {item.failed ?
              <RetryButton item={item} onRetry={send} /> :
              (
                <Progress
                  value={Math.round(item.progress * 100)}
                  aria-label="Uploading"
                  size="sm"
                  className="absolute inset-x-2 bottom-2 w-auto"
                />
              )}
            <RemoveButton value={item.key} onRemove={discard} />
          </motion.div>
        ))}
      </AnimatePresence>
      {room > 0 ?
        (
          <button
            type="button"
            onClick={choose}
            className="grid size-[72px] shrink-0 place-items-center rounded-lg text-icon-strong shadow-[inset_0_0_0_1.5px_var(--color-border-strong)] transition-[background-color,color,scale] duration-150 ease-quick-out outline-none hover:bg-hover hover:text-fg focus-ring active:scale-96"
          >
            <ImagePlusIcon aria-hidden="true" className="size-5" />
            <span className="sr-only">Add images, or drop or paste them here</span>
          </button>
        ) :
        null}
      <input ref={picker} type="file" accept={ACCEPT} multiple hidden onChange={pick} />
    </div>
  )
}
