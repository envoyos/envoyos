/**
 * Optional public details for the installation's first passkey.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { CameraIcon, UserPlus } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Effect } from "effect"
import { useRef, useState } from "react"

// Crop locally so the original photo and its metadata never leave the browser.
const crop = Effect.fnUntraced(function*(file: File, canvas: HTMLCanvasElement) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
    return yield* Effect.fail("Choose a JPEG, PNG or WebP up to 10 MB.")
  }

  const bitmap = yield* Effect.tryPromise(() => createImageBitmap(file))

  return yield* Effect.try(() => {
    const context = canvas.getContext("2d")!
    const side = Math.min(bitmap.width, bitmap.height)

    context.fillStyle = "#fff"
    context.fillRect(0, 0, 256, 256)
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256)

    for (const quality of [0.88, 0.7, 0.5]) {
      const encoded = canvas.toDataURL("image/jpeg", quality).split(",")[1]
      if (encoded && encoded.length <= 48000) return encoded
    }

    throw new Error("Photo too large")
  }).pipe(Effect.ensuring(Effect.sync(() => bitmap.close())))
})

/** @internal */
export function OwnerProfile() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [photo, setPhoto] = useState("")
  const [feedback, setFeedback] = useState("")
  const [busy, setBusy] = useState(false)

  function choose(file: File) {
    setBusy(true)
    setPhoto("")
    setFeedback("")

    Effect.runFork(
      crop(file, canvas.current!).pipe(
        Effect.match({
          onSuccess: setPhoto,
          onFailure: (error) =>
            setFeedback(typeof error === "string" ? error : "Could not read this image. Try a different photo.")
        }),
        Effect.ensuring(Effect.sync(() => setBusy(false)))
      )
    )
  }

  return (
    <fieldset className="rounded-lg border border-hairline p-3">
      <legend className="px-1 font-medium">Owner setup</legend>
      <div className="flex items-center gap-3">
        <label
          className="relative size-12 shrink-0 cursor-pointer overflow-hidden rounded-full bg-field focus-within:ring-2 focus-within:ring-focus hover:bg-hover"
          title="Choose a public photo"
        >
          <canvas ref={canvas} width={256} height={256} hidden={!photo} className="size-full" />
          {!photo && <CameraIcon size={19} className="m-auto mt-3.5 text-fg-muted" />}
          <input
            type="file"
            aria-label="Choose owner photo"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            className="absolute inset-0 m-0! size-full cursor-pointer opacity-0"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ""
              if (file) choose(file)
            }}
          />
        </label>
        <label className="min-w-0 flex-1">
          Display name <span>Optional</span>
          <Input id="owner-name" placeholder="Your name" autoComplete="off" maxLength={64} />
        </label>
      </div>
      <input type="hidden" id="owner-photo" value={photo} disabled={busy} />
      {photo && (
        <button
          type="button"
          className="justify-self-start text-xs text-fg-muted hover:text-fg"
          onClick={() => setPhoto("")}
        >
          Remove photo
        </button>
      )}
      {feedback && <p role="alert" className="text-xs text-danger">{feedback}</p>}
      <p className="text-xs text-pretty!">
        {busy
          ? "Preparing photo…"
          : "Your name and photo are optional. Both appear publicly on Home, Console and link previews."}
      </p>
      <Button variant="primary" className="min-h-9 rounded-lg" data-mode="bootstrap">
        <UserPlus />Enroll owner
      </Button>
    </fieldset>
  )
}
