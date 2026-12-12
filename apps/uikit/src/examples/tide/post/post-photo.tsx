import { useCallback, useState } from "react"

import { ImageOffIcon } from "lucide-react"

import { cn } from "@envoyos/ui/lib/cn"
import { photoSources } from "./media-sources.ts"

type Status = "loading" | "loaded" | "failed"

/**
 * An image from X's servers: sized by `srcSet`, lazy, sent without a referrer, fading in once decoded over a quiet
 * fill. An image X no longer serves becomes a muted glyph in the same box, so nothing around it moves.
 */
export function PostPhoto({
  url,
  width,
  alt,
  sizes,
  className
}: {
  readonly url: string
  readonly width: number
  readonly alt: string | null
  readonly sizes: string
  readonly className?: string
}) {
  const [status, setStatus] = useState<Status>("loading")
  const { src, srcSet } = photoSources(url, width)
  const loaded = useCallback(() => setStatus("loaded"), [])
  const failed = useCallback(() => setStatus("failed"), [])
  // A cached image can finish before React attaches `onLoad`.
  const measure = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete === true && image.naturalWidth > 0) {
      setStatus("loaded")
    }
  }, [])

  if (status === "failed") {
    return (
      <div className={cn("grid size-full place-items-center bg-bg-3 text-icon", className)}>
        <ImageOffIcon aria-hidden="true" className="size-5" strokeWidth={1.75} />
        <span className="sr-only">{alt ?? "Image unavailable"}</span>
      </div>
    )
  }
  return (
    <img
      ref={measure}
      src={src}
      {...(srcSet === "" ? {} : { srcSet, sizes })}
      alt={alt ?? ""}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      data-status={status}
      onLoad={loaded}
      onError={failed}
      className={cn(
        "size-full object-cover opacity-0 transition-opacity duration-300 ease-quick-out data-[status=loaded]:opacity-100",
        className
      )}
    />
  )
}
