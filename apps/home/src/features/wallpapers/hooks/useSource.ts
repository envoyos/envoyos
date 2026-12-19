/**
 * Release local wallpaper URLs when a poster, media file or frame changes.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useState } from "react"

/** @internal */
export function useSource(file: Blob | undefined) {
  const [source, set] = useState("")

  useEffect(() => {
    const url = file ? URL.createObjectURL(file) : ""
    set(url)

    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [file])

  return source
}
