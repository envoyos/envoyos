/**
 * Public workspace identity and private owner sign-in.
 * @stability unstable
 * @since 0.0.1
 */
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { CameraIcon, PencilIcon, UserPlus, XIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Spinner } from "@envoyos/ui/spinner"
import { Effect } from "effect"
import { useRef, useState } from "react"

import { PasswordFields } from "./PasswordFields.tsx"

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
  const picker = useRef<HTMLInputElement>(null)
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
            setFeedback(typeof error === "string" ? error : "Could not read this image. Try a different logo.")
        }),
        Effect.ensuring(Effect.sync(() => setBusy(false)))
      )
    )
  }

  return (
    <fieldset>
      <legend className="sr-only">Owner setup</legend>
      <div className="grid gap-2">
        <label htmlFor="workspace-name">Workspace name</label>
        <div className="flex items-center gap-3">
          <div className="owner-photo relative size-9 shrink-0 pointer-coarse:size-11">
            <label
              className="relative size-full cursor-pointer overflow-hidden rounded-full bg-panel shadow-hairline focus-within:ring-2 focus-within:ring-focus hover:bg-[color-mix(in_srgb,var(--color-field),var(--color-ink)_3%)]"
              title={photo ? "Change workspace logo" : "Choose a public workspace logo"}
            >
              <canvas ref={canvas} width={256} height={256} hidden={!photo} className="absolute inset-0 size-full" />
              {photo && (
                <span className="edit-photo absolute inset-0 grid place-items-center bg-black/50 text-white">
                  <PencilIcon size={16} />
                </span>
              )}
              {!photo && !busy && <CameraIcon size={17} className="absolute inset-0 m-auto text-fg" />}
              {busy && <Spinner className="absolute inset-0 m-auto" />}
              <input
                ref={picker}
                type="file"
                aria-label="Choose workspace logo"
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
            <span className="sr-only" role="status">{busy ? "Preparing logo…" : ""}</span>
            {photo && (
              <button
                type="button"
                aria-label="Remove workspace logo"
                className="remove-photo absolute left-[85%] top-[85%] grid size-6 -translate-1/2 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-focus"
                onClick={() => {
                  setPhoto("")
                  picker.current?.focus()
                }}
              >
                <span className="grid size-4.5 place-items-center rounded-full bg-panel text-fg shadow-hairline hover:bg-hover pointer-coarse:size-5">
                  <XIcon size={12} strokeWidth={2} />
                </span>
              </button>
            )}
          </div>
          <Input
            id="workspace-name"
            className="flex-1"
            placeholder="Public workspace name"
            defaultValue={installation?.name ?? "Workspace"}
            required
            autoComplete="off"
            maxLength={64}
          />
        </div>
      </div>
      <label>
        Display name
        <Input id="owner-name" placeholder="Your name" autoComplete="name" maxLength={64} />
      </label>
      <PasswordFields create />
      <input type="hidden" id="owner-photo" value={photo} disabled={busy} />
      {feedback && <p role="alert" className="text-xs text-danger">{feedback}</p>}
      <Button type="submit" variant="primary" className="min-h-9 rounded-lg" data-mode="bootstrap">
        <UserPlus />Set up workspace
      </Button>
    </fieldset>
  )
}
