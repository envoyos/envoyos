/**
 * The workspace's name and logo at the top of first setup.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation } from "@envoyos/react/Branding"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError } from "@envoyos/ui/field"
import { FileInput } from "@envoyos/ui/file-input"
import { PencilIcon, PlusIcon, XIcon } from "@envoyos/ui/icons"
import { Input, InputGroupInput } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Spinner } from "@envoyos/ui/spinner"
import { Exit, Option } from "effect"
import { useRef, useState } from "react"

import { cropLogoAtom } from "../atoms/workspaceLogo.ts"
import { fieldError } from "../model/fieldError.ts"
import type { TextFieldApi } from "./TextField.tsx"

/**
 * The name a new workspace starts with: the bundled installation name, or "Workspace".
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultWorkspaceName = installation?.name ?? "Workspace"

function WorkspaceTitle({ field }: { readonly field: TextFieldApi }) {
  const input = useRef<HTMLInputElement>(null)
  const name = field.state.value
  const error = fieldError(field.state.meta)

  return (
    <Field invalid={!!error} className="min-w-0 items-center">
      <div className="flex min-w-0 max-w-full items-center justify-center gap-1">
        <h1 className="flex min-w-0 items-baseline gap-[0.24em]" aria-label={`Set up ${name.trim() || "workspace"}`}>
          <span className="shrink-0">Set up</span>
          <span className="relative min-w-0">
            <span aria-hidden="true" className="invisible block overflow-hidden pr-0.5 whitespace-pre">
              {name || "e.g. Rivera Family"}
            </span>
            <InputGroupInput
              ref={input}
              id="workspace-name"
              name={field.name}
              aria-label="Workspace name"
              aria-invalid={!!error}
              className="absolute inset-0 size-full px-0 tracking-[inherit] truncate shadow-[0_1px_var(--color-fg-muted)] outline-none focus:text-clip focus:shadow-[0_2px_var(--color-focus)]"
              placeholder="e.g. Rivera Family"
              value={name}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
              onBlur={field.handleBlur}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  event.currentTarget.blur()
                }
              }}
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
      {error && <FieldError role="alert">{error}</FieldError>}
    </Field>
  )
}

/**
 * The workspace logo and name. `workspace` is the form's name field. The cropped logo is base64 JPEG in `photo`,
 * empty for none, and `busy` is true while a chosen image is processed.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkspaceHeader({ workspace, photo, setPhoto, busy, setBusy }: {
  readonly workspace: TextFieldApi
  readonly photo: string
  readonly setPhoto: (photo: string) => void
  readonly busy: boolean
  readonly setBusy: (busy: boolean) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [feedback, setFeedback] = useState("")
  const cropLogo = useAtomSet(cropLogoAtom, { mode: "promiseExit" })

  function choose(file: File) {
    setBusy(true)
    setPhoto("")
    setFeedback("")

    void cropLogo({ file, canvas: canvas.current! }).then((exit) => {
      setBusy(false)
      if (Exit.isSuccess(exit)) return setPhoto(exit.value)

      const unsupported = Exit.findErrorOption(exit).pipe(Option.exists((error) => error._tag === "UnsupportedLogo"))
      setFeedback(
        unsupported ? "Choose a JPEG, PNG or WebP up to 10 MB." : "Could not read this image. Try a different logo."
      )
    })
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
      <WorkspaceTitle field={workspace} />
      <Input type="hidden" id="owner-photo" value={photo} disabled={busy} />
      {feedback && <p role="alert" className="text-xs text-danger">{feedback}</p>}
    </div>
  )
}
