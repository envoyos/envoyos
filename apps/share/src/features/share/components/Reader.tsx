/**
 * The live host writes authorized text and media into these stable regions.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, buttonVariants } from "@envoyos/ui/button"
import { ArrowUpRight, Download, FileText, FolderIcon, FolderOpenIcon, InfoIcon } from "@envoyos/ui/icons"

import { Composer } from "./Composer.tsx"

/** @internal */
export function Reader() {
  return (
    <section id="reader" hidden className="group/reader">
      <header className="flex flex-wrap items-center gap-4 px-5 py-5 sm:px-7 sm:py-6">
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-3.5">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
            <FileText size={23} className="group-data-collection/reader:hidden" />
            <FolderIcon size={23} className="hidden group-data-collection/reader:block" />
          </div>
          <div className="min-w-0 space-y-1">
            <h1
              id="shared-title"
              tabIndex={-1}
              className="text-lg leading-snug font-semibold tracking-tight wrap-anywhere outline-none"
            >
              <span id="name" dir="auto">Shared text</span>
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-fg-muted">
              <span id="meta" className="empty:hidden"></span>
              <span id="version" className="empty:hidden"></span>
            </div>
          </div>
        </div>
        <a
          id="save"
          className={buttonVariants({ variant: "primary", shape: "rounded", size: "lg" }) + " max-sm:w-full"}
          hidden
        >
          <Download />Download file
        </a>
        <Button type="button" id="download" size="lg" shape="rounded" className="max-sm:w-full" hidden>
          <Download />Download text
        </Button>
      </header>
      <div id="media" className="empty:hidden"></div>
      <pre
        id="preview"
        dir="auto"
        className="border-t border-hairline px-5 py-6 font-sans text-[15px] leading-[1.75] whitespace-pre-wrap wrap-anywhere empty:hidden sm:p-7"
      ></pre>
      <div id="attachments" className="grid gap-4 px-5 pb-6 empty:hidden sm:px-8"></div>
      <div
        id="empty"
        hidden
        className="grid justify-items-center gap-2 border-t border-hairline px-5 py-12 text-center"
      >
        <FolderOpenIcon className="mb-2 text-fg-muted" size={32} />
        <h2 className="text-base font-medium">This collection is empty.</h2>
        <p className="text-fg-muted">Ask the owner to add files to this collection.</p>
      </div>
      <ul id="collection" hidden className="border-t border-hairline p-2">
        <li>
          <a className="focus-ring flex items-center gap-3 rounded-lg px-3 py-3 font-medium transition-colors hover:bg-hover active:bg-pressed motion-reduce:transition-none sm:px-5">
            <FileText size={18} className="shrink-0 text-fg-muted" />
            <span dir="auto" className="min-w-0 flex-1 wrap-anywhere"></span>
            <Download size={16} className="shrink-0 text-fg-muted group-data-open/reader:hidden" />
            <ArrowUpRight size={16} className="hidden shrink-0 text-fg-muted group-data-open/reader:block" />
          </a>
        </li>
      </ul>
      <p className="hidden items-start gap-2 border-t border-hairline bg-bg-2/50 px-5 py-4 text-xs leading-5 text-fg-muted group-has-[#save:not([hidden])]/reader:flex sm:px-7">
        <InfoIcon size={15} className="mt-0.5 shrink-0" />
        Downloaded files stay on your device after access ends.
      </p>
      <Composer mode="comment" />
    </section>
  )
}
