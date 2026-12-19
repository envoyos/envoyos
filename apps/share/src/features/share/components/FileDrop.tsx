/**
 * An accessible file picker that also accepts a single native file drop.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { FileInput } from "@envoyos/ui/file-input"
import { ArrowUpIcon, CloudUpload, FileText, Trash2Icon } from "@envoyos/ui/icons"
import { useState } from "react"

import { fileSize } from "../presentation.ts"
import { Envelope } from "./Envelope.tsx"

/** @internal */
export function FileDrop({ example }: { example?: File | undefined }) {
  const [file, setFile] = useState(example)
  const [over, setOver] = useState(false)

  return (
    <form id="drop" hidden onReset={() => setFile(undefined)} className="grid gap-6 p-5 sm:p-7">
      <header className="space-y-1.5">
        <h1 tabIndex={-1} className="share-title">Send a file</h1>
        <p className="text-fg-muted">Send one file at a time.</p>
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
              <span className="text-xs text-fg-muted">{fileSize(file.size)}</span>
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
          onChange={(event) => setFile(event.currentTarget.files?.[0])}
          onDragEnter={() => setOver(true)}
          onDragLeave={() => setOver(false)}
          onDrop={() => setOver(false)}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default disabled:opacity-0"
        />
      </label>
      <progress id="transfer" aria-label="File upload" hidden />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button
          type="button"
          variant="ghost"
          shape="rounded"
          size="lg"
          id="discard"
          className="me-auto text-danger"
          hidden
        >
          <Trash2Icon />Discard unfinished upload
        </Button>
        <Button type="submit" shape="rounded" size="lg" disabled={!file} className="h-9 px-4 max-sm:w-full">
          <CloudUpload />
          <span id="send-label">Send file</span>
        </Button>
      </div>
    </form>
  )
}
