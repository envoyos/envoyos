import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { Button } from "@envoyos/tide-ui/button"
import { toast } from "@envoyos/tide-ui/toast"
import * as Exit from "effect/Exit"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { CameraIcon } from "lucide-react"
import { type ChangeEvent, useCallback, useRef, useState } from "react"
import { profilePhotoAtom } from "../../../atoms/session.ts"
import { ProfileAvatar } from "../../../components/ProfileAvatar.tsx"
import { sessionReactivityKey, TideApiClient } from "../../../lib/api/client.ts"

const savePhotoAtom = TideApiClient.mutation("me", "setPhoto")
const formats = ["image/jpeg", "image/png", "image/webp"]

// Re-encoding strips location metadata and keeps even a large source photo within the API's body limit.
async function squarePhoto(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const side = Math.min(bitmap.width, bitmap.height)
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 256
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Canvas unavailable")
    context.fillStyle = "#fff"
    context.fillRect(0, 0, 256, 256)
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256)
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("JPEG encoding failed")), "image/jpeg", 0.88)
    )
    return new Uint8Array(await jpeg.arrayBuffer())
  } finally {
    bitmap.close()
  }
}

export function ProfilePhoto({ name }: { readonly name: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const photo = useAtomValue(profilePhotoAtom)
  const retry = useAtomRefresh(profilePhotoAtom)
  const save = useAtomSet(savePhotoAtom, { mode: "promiseExit" })
  const choose = useCallback(() => input.current?.click(), [])
  const update = useCallback(async (file: File | null) => {
    if (file && (!formats.includes(file.type) || file.size > 10 * 1024 * 1024)) {
      toast.error({ title: "Choose a JPG, PNG or WebP up to 10 MB." })
      return
    }
    setBusy(true)
    try {
      const image = file ? await squarePhoto(file) : null
      const result = await save({ payload: { image }, reactivityKeys: [sessionReactivityKey] })
      if (Exit.isFailure(result)) toast.error({ title: "Couldn't save your photo. Try again." })
      else toast.success({ title: file ? "Photo updated" : "Photo removed" })
    } catch {
      toast.error({ title: "Couldn't read that image. Choose another photo." })
    } finally {
      setBusy(false)
    }
  }, [save])
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ""
    if (file) void update(file)
  }, [update])
  const remove = useCallback(() => void update(null), [update])
  const hasPhoto = AsyncResult.isSuccess(photo) && photo.value.image !== null
  return (
    <div className="flex items-center gap-4 py-4">
      <ProfileAvatar name={name} size="xl" />
      <div className="grid gap-2">
        <input type="file" ref={input} hidden accept={formats.join(",")} aria-label="Profile photo" onChange={change} />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={choose} loading={busy} disabled={busy}>
            <CameraIcon />
            {hasPhoto ? "Change photo" : "Upload photo"}
          </Button>
          {hasPhoto && <Button size="sm" variant="ghost" disabled={busy} onClick={remove}>Remove</Button>}
          {AsyncResult.isFailure(photo) && (
            <Button size="sm" variant="ghost" onClick={retry}>Retry loading photo</Button>
          )}
        </div>
        <p className="text-[13px] text-fg-muted">JPG, PNG or WebP up to 10 MB.</p>
      </div>
    </div>
  )
}
