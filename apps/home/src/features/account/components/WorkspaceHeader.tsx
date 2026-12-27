/**
 * The workspace's name and logo at the top of first setup.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation } from "@envoyos/react/Branding"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { PencilIcon, PlusIcon, XIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Label } from "@envoyos/ui/label"
import { Spinner } from "@envoyos/ui/spinner"
import { Exit, Option } from "effect"
import { useRef, useState } from "react"

import { cropLogoAtom } from "../atoms/workspaceLogo.ts"
import { TextField, type TextFieldApi } from "./TextField.tsx"

/**
 * The name a new workspace starts with: the bundled installation name, or "Workspace".
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultWorkspaceName = installation?.name ?? "Workspace"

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
    <div className="grid gap-1.5">
      <div className="flex items-start gap-4">
        <div className="group/photo relative mt-0.5 size-14 shrink-0">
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
              <span className="absolute inset-0 grid place-items-center rounded-[22%] bg-black/50 text-white opacity-0 transition-opacity duration-150 group-focus-within/photo:opacity-100 group-hover/photo:opacity-100">
                <PencilIcon size={16} aria-hidden="true" />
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
              className="absolute -right-1.5 -bottom-1.5 grid size-6 cursor-pointer place-items-center rounded-full"
              onClick={() => {
                setPhoto("")
                picker.current?.focus()
              }}
            >
              <span className="grid size-5 place-items-center rounded-full bg-panel text-fg shadow-hairline hover:bg-hover">
                <XIcon size={14} />
              </span>
            </Button>
          )}
        </div>
        <TextField
          field={workspace}
          label="Workspace name"
          id="workspace-name"
          placeholder="e.g. Rivera Family"
          autoComplete="off"
          maxLength={64}
        />
      </div>
      <Input type="hidden" id="owner-photo" value={photo} disabled={busy} />
      {feedback && <p role="alert" className="text-xs leading-4 font-medium text-danger-fg">{feedback}</p>}
    </div>
  )
}
