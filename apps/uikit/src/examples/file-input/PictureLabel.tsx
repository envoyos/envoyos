/**
 * File input example: a label styled as a button, with the file input laid invisibly over it.
 * @stability unstable
 * @since 0.0.1
 */
import { type ChangeEvent, useEffect, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { FileInput } from "@envoyos/ui/file-input"
import { Label } from "@envoyos/ui/label"

/**
 * A label styled as a button, with the file input laid invisibly over it.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function PictureLabel() {
  const [photo, setPhoto] = useState<{ readonly name: string; readonly url: string } | null>(null)

  // Release the preview's object URL when it is replaced or the component unmounts.
  useEffect(() => {
    if (photo === null) return

    return () => URL.revokeObjectURL(photo.url)
  }, [photo])

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ""

    if (file) setPhoto({ name: file.name, url: URL.createObjectURL(file) })
  }

  return (
    <div className="flex items-center gap-3 text-xs">
      <Avatar name="Ana Silva" size="md" src={photo === null ? "" : photo.url} />
      {/* The input covers the label, so a click or tap anywhere on it opens the chooser. */}
      <Label className="relative overflow-hidden rounded-full bg-field px-3 py-1.5 font-medium focus-within:shadow-focus">
        Upload photo
        <FileInput
          aria-label="Choose a profile photo"
          accept="image/jpeg,image/png,image/webp"
          onChange={choose}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </Label>
      <span className="text-fg-subtle" aria-live="polite">{photo === null ? "JPEG, PNG or WebP" : photo.name}</span>
    </div>
  )
}
