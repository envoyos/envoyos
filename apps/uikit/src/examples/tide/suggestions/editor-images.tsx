import { useCallback, useMemo, useState } from "react"

import type { MediaId } from "../../domain/Ids.ts"

import { Field } from "./editor-fields.tsx"
import { type DraftImage, SuggestionImages, type UploadImage } from "./suggestion-images.tsx"

/**
 * How the editor adds and removes a draft's images. Each change reaches the saved draft as it happens (an upload is
 * confirmed into it, a removal deletes the image), so Save only places them; without this, images stay as they are.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface EditorImages {
  /** The draft's images with links to show them (an empty URL while one loads). */
  readonly known: ReadonlyArray<DraftImage>
  /** Uploads one file into the saved draft, at a thread's part `part`, and gives back the stored image. */
  readonly upload: (part: number) => UploadImage
  /** Takes an image out of the saved draft and deletes it. */
  readonly remove: (id: MediaId) => void
}

/**
 * The images of a post, a quote, a visual or one of a thread's posts: picked, dropped or pasted, up to four.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ImagesField({ media, images, part, onChange }: {
  readonly media: ReadonlyArray<MediaId> | undefined
  readonly images: EditorImages
  /** Where an upload lands in the saved draft: a thread's part, else 0. */
  readonly part: number
  readonly onChange: (media: ReadonlyArray<MediaId>) => void
}) {
  // Links of images uploaded while editing; the draft's own come with `known`.
  const [added, setAdded] = useState<ReadonlyMap<MediaId, string>>(new Map())
  const shown = useMemo(() =>
    (media ?? []).map((id) => ({
      id,
      url: added.get(id) ?? images.known.find((image) => image.id === id)?.url ?? ""
    })), [added, images.known, media])

  const { remove, upload } = images
  const change = useCallback((next: ReadonlyArray<DraftImage>) => {
    setAdded((current) => new Map([...current, ...next.map((image) => [image.id, image.url] as const)]))
    for (const id of media ?? []) {
      if (!next.some((image) => image.id === id)) remove(id)
    }
    onChange(next.map((image) => image.id))
  }, [media, onChange, remove])
  const uploadHere = useMemo(() => upload(part), [part, upload])

  return (
    <Field label="Images">
      <SuggestionImages images={shown} onChange={change} upload={uploadHere} />
    </Field>
  )
}
