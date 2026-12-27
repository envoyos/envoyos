/**
 * An accessible file picker that also accepts a single native file drop. The upload state comes from the caller.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpIcon, CloudUpload, FileText, Trash2Icon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { useEffect, useRef, useState } from "react"

import type { Upload } from "../model/shareState.ts"
import { Envelope } from "./Envelope.tsx"

/**
 * A file picker and drop zone that shows the caller's upload state.
 * @internal
 */
export function FileDrop({ upload, example, onChoose, onSend, onDiscard }: {
  upload: Upload
  example?: File | undefined
  onChoose: () => void
  onSend: (file: File) => void
  onDiscard: () => void
}) {
  const format = useFormat()
  const [file, setFile] = useState(example)
  const [over, setOver] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const progress = upload._tag === "Running" || upload._tag === "Paused" ? upload.progress : undefined
  const reset = upload._tag === "Sent" || upload._tag === "Idle" && upload.cleared

  useEffect(() => heading.current?.focus(), [])

  useEffect(() => {
    if (!reset) return

    form.current?.reset()
    setFile(undefined)
  }, [reset])

  return (
    <form
      ref={form}
      id="drop"
      onSubmit={(event) => {
        event.preventDefault()
        if (file) onSend(file)
      }}
      className="grid gap-6 p-5 sm:p-7"
    >
      <header className="space-y-1.5">
        <h1 ref={heading} tabIndex={-1} className="share-title">Send a file</h1>
        <p className="text-fg-muted">It goes straight to the owner.</p>
      </header>
      <label
        data-over={over || undefined}
        className="group/picker relative grid min-h-52 min-w-0 grid-cols-[minmax(0,1fr)] place-content-center justify-items-center gap-1.5 rounded-xl border border-dashed border-border-strong bg-bg/70 px-4 py-6 text-center has-enabled:hover:border-accent has-enabled:hover:bg-accent/5 has-focus-visible:ring-2 has-focus-visible:ring-focus has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-bg data-over:border-accent data-over:bg-accent/10 motion-safe:transition-colors"
      >
        <Envelope>
          <ArrowUpIcon strokeWidth={2.1} />
        </Envelope>
        {file ?
          (
            <>
              <span dir="auto" className="mt-1 flex min-w-0 max-w-full items-center gap-2 font-medium wrap-anywhere">
                <FileText size={16} className="shrink-0 text-fg-muted" />
                {file.name}
              </span>
              <span className="text-xs text-fg-muted">{format.bytes(file.size)}</span>
              <span className="text-xs font-medium text-accent group-has-disabled/picker:hidden">
                Choose another file
              </span>
            </>
          ) :
          (
            <>
              <span className="mt-1 font-medium">{over ? "Drop the file here" : "Drag a file here"}</span>
              <span className="text-[13px] text-fg-muted">
                or <span className="font-medium text-accent group-hover/picker:underline">browse files</span>
              </span>
            </>
          )}
        <FileInput
          id="source"
          aria-label="File to send"
          required={!example || !file}
          onChange={(event) => {
            setFile(event.currentTarget.files?.[0])
            onChoose()
          }}
          onDragEnter={() => setOver(true)}
          onDragLeave={() => setOver(false)}
          onDrop={() => setOver(false)}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default disabled:opacity-0"
        />
      </label>
      <Progress
        id="transfer"
        aria-label="File upload"
        hidden={!progress}
        value={progress?.transferred ?? 0}
        max={progress?.total ?? 1}
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          type="button"
          variant="ghost"
          shape="rounded"
          size="lg"
          id="discard"
          className="me-auto text-danger-fg"
          hidden={!(upload._tag === "Paused" || upload._tag === "Idle" && upload.discard)}
          onClick={onDiscard}
        >
          <Trash2Icon />Discard unfinished upload
        </Button>
        <Button type="submit" shape="rounded" size="lg" disabled={!file} className="px-4 max-sm:w-full">
          <CloudUpload />
          <span id="send-label">
            {upload._tag === "Paused" || upload._tag === "Idle" && upload.resume ? "Resume upload" : "Send file"}
          </span>
        </Button>
      </div>
    </form>
  )
}
