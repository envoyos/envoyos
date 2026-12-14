/**
 * Optional public details for the installation's first passkey.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar, Button, Field, Fieldset, Input } from "@envoyos/glass-ui"
import { Effect } from "effect"
import { useRef, useState } from "react"

import { AccountSymbol } from "./AccountSymbol.tsx"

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
    <Fieldset.Root className="text-left">
      <Fieldset.Legend>Owner setup</Fieldset.Legend>
      <div className="flex items-end gap-3">
        <canvas ref={canvas} width={256} height={256} hidden />
        <label className="relative flex shrink-0 rounded-full focus-within:ring-2" title="Choose a public photo">
          <Avatar
            src={photo ? "data:image/jpeg;base64," + photo : ""}
            fallback={<AccountSymbol name="camera" size={20} />}
            size={44}
          />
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
        <Field.Root className="min-w-0 flex-1">
          <Field.Label>Display name</Field.Label>
          <Input
            className="w-full"
            id="owner-name"
            name="owner-name"
            placeholder="Your name"
            autoComplete="off"
            maxLength={64}
          />
        </Field.Root>
      </div>
      <input type="hidden" id="owner-photo" value={photo} disabled={busy} />
      {photo && (
        <Button
          type="button"
          size="small"
          variant="clear"
          onClick={() => setPhoto("")}
        >
          Remove photo
        </Button>
      )}
      {feedback && <p role="alert" className="text-xs font-semibold">{feedback}</p>}
      <p className="text-xs text-pretty">
        {busy
          ? "Preparing photo…"
          : "Your name and photo are optional. Both appear publicly on Home, Console and link previews."}
      </p>
      <Button type="button" block variant="prominent" data-mode="bootstrap">
        Enroll owner
      </Button>
    </Fieldset.Root>
  )
}
