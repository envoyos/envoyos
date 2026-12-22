/**
 * An inline image, audio or video preview of a shared file.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef, useState } from "react"

import { mediaKind } from "../model/presentation.ts"

const unavailable = "Preview unavailable for this file."

/**
 * An inline image, audio or video preview, hidden while the item is concealed.
 * @internal
 */
export function Media({ file, url, concealed }: {
  file: { readonly name: string; readonly mediaType: string }
  url: string
  concealed: boolean
}) {
  const [failed, setFailed] = useState(false)
  const player = useRef<HTMLMediaElement | null>(null)
  const kind = mediaKind(file.mediaType)

  useEffect(() => {
    if (concealed) player.current?.pause()
  }, [concealed])

  useEffect(() => {
    const element = player.current

    // Unmounting alone keeps a stream downloading. Clear the source so ended access stops the transfer.
    return () => {
      element?.removeAttribute("src")
      element?.load()
    }
  }, [url])

  if (!kind || failed) return unavailable
  if (kind === "image") return <img alt={file.name} src={url} onError={() => setFailed(true)} />

  const Player = kind
  const attach = (element: HTMLMediaElement | null) => {
    player.current = element
  }

  return <Player ref={attach} controls aria-label={file.name} src={url} onError={() => setFailed(true)} />
}
