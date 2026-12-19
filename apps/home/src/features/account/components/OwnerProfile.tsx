/**
 * Public workspace identity and private owner sign-in.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"
import { FieldLegend, FieldSet } from "@envoyos/ui/field"
import { FileInput } from "@envoyos/ui/file-input"
import { PencilIcon, PlusIcon, UserPlus, XIcon } from "@envoyos/ui/icons"
import { Input, InputGroupInput } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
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

function WorkspaceTitle() {
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(installation?.name ?? "Workspace")

  return (
    <div className="flex min-w-0 max-w-full items-center justify-center gap-1">
      <h1 className="flex min-w-0 items-baseline gap-[0.24em]" aria-label={`Set up ${name.trim() || "workspace"}`}>
        <span className="shrink-0">Set up</span>
        <span className="relative min-w-0">
          <span aria-hidden="true" className="invisible block overflow-hidden pr-0.5 whitespace-pre">
            {name || "Workspace"}
          </span>
          <InputGroupInput
            ref={input}
            id="workspace-name"
            name="workspace"
            aria-label="Workspace name"
            className="absolute inset-0 size-full px-0 tracking-[inherit] truncate shadow-[0_1px_var(--color-fg-muted)] outline-none focus:text-clip focus:shadow-[0_2px_var(--color-focus)]"
            placeholder="Workspace"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
            required
            autoComplete="off"
            maxLength={64}
          />
        </span>
      </h1>
      <Button
        variant="unstyled"
        size="custom"
        type="button"
        aria-label="Edit workspace name"
        className="edit-workspace grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-muted hover:bg-hover hover:text-ink focus-ring pointer-coarse:size-11"
        onClick={() => {
          const field = input.current
          if (!field) {
            return
          }
          field.focus()
          field.setSelectionRange(field.value.length, field.value.length)
        }}
      >
        <PencilIcon size={20} aria-hidden="true" />
      </Button>
    </div>
  )
}

/** @internal */
export function WorkspaceHeader() {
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
    <div className="grid min-w-0 grid-cols-1 justify-items-center gap-2.5 pb-1">
      <div className="account-emblem">
        <div className="owner-photo relative size-14">
          <Label
            className="relative block size-full cursor-pointer rounded-[22%] shadow-raised focus-within:ring-2 focus-within:ring-focus"
            title={photo ? "Change workspace logo" : "Add workspace logo"}
          >
            <canvas
              ref={canvas}
              width={256}
              height={256}
              hidden={!photo}
              className="absolute inset-0 size-full rounded-[22%]"
            />
            {!photo && !busy && (
              <>
                <IdentityMark app="auth" size={56} />
                <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-panel text-ink shadow-hairline">
                  <PlusIcon size={14} aria-hidden="true" />
                </span>
              </>
            )}
            {photo && (
              <span className="edit-photo absolute inset-0 grid place-items-center rounded-[22%] bg-black/50 text-white!">
                <PencilIcon size={18} aria-hidden="true" />
              </span>
            )}
            {busy && <Spinner className="absolute inset-0 m-auto" />}
            <FileInput
              ref={picker}
              aria-label="Choose workspace logo"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              className="absolute inset-0 m-0! size-full cursor-pointer opacity-0 disabled:opacity-0"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ""
                if (file) choose(file)
              }}
            />
          </Label>
          <span className="sr-only" role="status">{busy ? "Preparing logo…" : ""}</span>
          {photo && (
            <Button
              variant="unstyled"
              size="custom"
              type="button"
              aria-label="Remove workspace logo"
              className="remove-photo absolute -right-1.5 -bottom-1.5 grid size-6 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-focus"
              onClick={() => {
                setPhoto("")
                picker.current?.focus()
              }}
            >
              <span className="grid size-5 place-items-center rounded-full bg-panel text-fg shadow-hairline hover:bg-hover">
                <XIcon size={12} strokeWidth={2} />
              </span>
            </Button>
          )}
        </div>
      </div>
      <WorkspaceTitle />
      <Input type="hidden" id="owner-photo" value={photo} disabled={busy} />
      {feedback && <p role="alert" className="text-xs text-danger">{feedback}</p>}
    </div>
  )
}

/** @internal */
export function OwnerProfile() {
  return (
    <FieldSet className="grid gap-3.5">
      <FieldLegend className="sr-only">Owner setup</FieldLegend>
      <Label className="block">
        Display name
        <Input id="owner-name" placeholder="Your name" autoComplete="name" maxLength={64} />
      </Label>
      <PasswordFields create />
      <Button type="submit" variant="primary" className="min-h-9 rounded-lg" data-mode="bootstrap">
        <UserPlus />Set up workspace
      </Button>
    </FieldSet>
  )
}
