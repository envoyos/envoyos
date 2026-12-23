/**
 * The opened item: its name, version, download, inline preview, collection files and comment form.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ArrowUpRight, Download, FileText, FolderIcon, FolderOpenIcon, InfoIcon } from "@envoyos/ui/icons"
import { type ReactNode, useEffect, useRef } from "react"

import { previewsAsText, textPreviewBytes } from "../model/presentation.ts"
import { type Grant, Item } from "../model/shareState.ts"
import { Media } from "./Media.tsx"

const titles = { File: "", Collection: "Shared collection", Document: "Shared document", Text: "Shared text" }

/**
 * The opened item with its download, inline preview and comment form.
 * @internal
 */
export function Reader({ grant, item = Item.Text({}), hidden, fileHref, concealed, onDownload, children }: {
  grant?: Grant | undefined
  item?: Exclude<Item, { _tag: "Drop" }> | undefined
  hidden: boolean
  fileHref: (id: string, download: boolean) => string
  concealed: boolean
  onDownload: () => void
  children?: ReactNode
}) {
  const format = useFormat()
  const heading = useRef<HTMLHeadingElement>(null)
  const actions = grant?.actions ?? []
  const download = actions.includes("download")
  const collection = item._tag === "Collection" ? item : undefined
  const entries = collection?.entries
  const file = item._tag === "File" ? item : undefined
  const media = file && actions.includes("preview") && !previewsAsText(file.file, textPreviewBytes)
    ? file.file
    : undefined
  const preview = file?.text ?? (item._tag === "Document" ? item.view?.content : undefined) ??
    (item._tag === "Text" ? item.content : undefined)
  const images = item._tag === "Document" ? item.view?.images ?? [] : []

  useEffect(() => {
    if (!hidden) heading.current?.focus()
  }, [hidden])

  return (
    <section
      id="reader"
      hidden={hidden}
      className="group/reader"
      data-collection={collection ? "" : undefined}
      data-open={collection && !download ? "" : undefined}
    >
      <header className="flex flex-wrap items-center gap-4 px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3.5">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
            <FileText size={23} className="group-data-collection/reader:hidden" />
            <FolderIcon size={23} className="hidden group-data-collection/reader:block" />
          </div>
          <div className="min-w-0 space-y-1">
            <h1
              ref={heading}
              id="shared-title"
              tabIndex={-1}
              className="text-lg leading-snug font-semibold tracking-tight wrap-anywhere outline-none"
            >
              <span id="name" dir="auto">
                {file?.file.name ?? (item._tag === "Document" ? item.view?.title : undefined) ?? titles[item._tag]}
              </span>
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted">
              <span id="meta" className="empty:hidden">
                {file
                  ? format.bytes(file.file.bytes)
                  : entries
                  ? entries.length === 1 ? "1 file" : format.number(entries.length) + " files"
                  : ""}
              </span>
              <span id="version" className="empty:hidden">
                {collection || hidden ? "" : grant?.live ? "Updates with the owner’s edits" : "Fixed version"}
              </span>
            </div>
          </div>
        </div>
        {file && download && (
          <a
            id="save"
            href={fileHref(file.file.id, true)}
            download={file.file.name}
            className={buttonVariants({ variant: "primary", shape: "rounded", size: "lg" }) + " max-sm:w-full"}
          >
            <Download />Download file
          </a>
        )}
        {(item._tag === "Text" || item._tag === "Document") && download && (
          <Button type="button" id="download" size="lg" shape="rounded" className="max-sm:w-full" onClick={onDownload}>
            <Download />Download text
          </Button>
        )}
      </header>
      <div id="media" className="empty:hidden">
        {media && <Media key={media.id} file={media} url={fileHref(media.id, false)} concealed={concealed} />}
      </div>
      <pre
        id="preview"
        dir="auto"
        className="border-t border-hairline px-5 py-6 font-sans text-[15px] leading-[1.75] whitespace-pre-wrap wrap-anywhere empty:hidden sm:p-7"
      >
        {preview}
      </pre>
      <div id="attachments" className="grid gap-4 px-5 pb-6 empty:hidden sm:px-8">
        {images.map((encoded, index) => (
          <img
            key={index}
            alt={"Shared image " + (index + 1)}
            className="max-h-80 w-full rounded-lg object-contain"
            src={"data:image/jpeg;base64," + encoded}
          />
        ))}
      </div>
      <div
        id="empty"
        hidden={entries?.length !== 0}
        className="grid justify-items-center gap-2 border-t border-hairline px-5 py-12 text-center"
      >
        <FolderOpenIcon className="mb-2 text-fg-muted" size={32} />
        <h2 className="text-base font-medium">This collection is empty.</h2>
        <p className="text-fg-muted">Ask the owner to add files to this collection.</p>
      </div>
      <ul id="collection" hidden={!entries?.length} className="border-t border-hairline p-2">
        {entries?.map(({ name, href }, index) => (
          <li key={index}>
            {/* Leaving the page ends access, so a file that only opens gets its own tab. */}
            <a
              href={href}
              download={download ? name : undefined}
              target={download ? undefined : "_blank"}
              rel={download ? undefined : "noopener noreferrer"}
              className="focus-ring flex items-center gap-3 rounded-lg px-3 py-3 font-medium transition-colors hover:bg-hover active:bg-pressed motion-reduce:transition-none sm:px-5"
            >
              <FileText size={18} className="shrink-0 text-fg-muted" />
              <span dir="auto" className="min-w-0 flex-1 wrap-anywhere">{name}</span>
              <Download size={16} className="shrink-0 text-fg-muted group-data-open/reader:hidden" />
              <ArrowUpRight size={16} className="hidden shrink-0 text-fg-muted group-data-open/reader:block" />
            </a>
          </li>
        ))}
      </ul>
      {file && download && (
        <p className="flex items-start gap-2 border-t border-hairline bg-bg-2/50 px-5 py-4 text-xs leading-5 text-fg-muted sm:px-7">
          <InfoIcon size={15} className="mt-0.5 shrink-0" />
          Downloaded files stay on your device after access ends.
        </p>
      )}
      {children}
    </section>
  )
}
