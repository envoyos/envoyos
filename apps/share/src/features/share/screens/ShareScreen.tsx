/**
 * One recipient task at a time, rendered from the screen state.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessFooter } from "@envoyos/react-host/AccessPanel"
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { Button } from "@envoyos/ui/button"
import { Link2Off, Pause, RefreshCwIcon } from "@envoyos/ui/icons"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { useEffect, useRef, useState } from "react"

import { Composer } from "../components/Composer.tsx"
import { Envelope } from "../components/Envelope.tsx"
import { FileDrop } from "../components/FileDrop.tsx"
import { PassphraseForm } from "../components/PassphraseForm.tsx"
import { Reader } from "../components/Reader.tsx"
import type { ShareActions, ShareView } from "../hooks/useShareState.ts"
import { fileUrl, stateMessage } from "../model/presentation.ts"

/**
 * Where preview links differ from live ones: the file links and the sign-in link.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ShareLinks {
  readonly fileHref?: ((id: string, download: boolean) => string) | undefined
  readonly signIn?: string | undefined
  readonly onSignIn?: (() => void) | undefined
  readonly example?: File | undefined
}

/**
 * The recipient screen for live and preview sessions. It renders `state` and calls `actions`; it sends no requests.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ShareScreen({ state, notice, busy, concealed, upload, actions, links = {} }: ShareView & {
  readonly actions: ShareActions
  readonly links?: ShareLinks
}) {
  const [draft, setDraft] = useState("")
  const [text, setText] = useState("")
  const unavailable = useRef<HTMLHeadingElement>(null)
  const message = stateMessage(state, !!draft.trim()) ?? notice
  const expired = state._tag === "Expired"
  const redeeming = ["NeedsPassphrase", "WrongPassphrase", "Checking"].includes(state._tag)
  const grant = "grant" in state ? state.grant : undefined
  const item = "item" in state ? state.item : undefined
  const drop = grant && (!item || item._tag === "Drop")
  const shown = item && item._tag !== "Drop" ? item : undefined
  const reader = shown && grant && (shown._tag === "File" || shown._tag === "Collection" ||
    grant.actions.includes("preview") || grant.actions.includes("download"))
  const composer = shown?._tag === "Text" && grant?.actions.includes("upload")
  const commenting = shown?._tag === "Document" && shown.view && grant?.actions.includes("comment")

  useEffect(() => {
    if (expired) unavailable.current?.focus()
  }, [expired])

  return (
    <main className="share-page flex min-h-dvh flex-col bg-bg text-sm text-fg">
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-8">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <IdentityMark app="share" size={24} />
          <span className="font-semibold tracking-tight wrap-anywhere">{identity?.name ?? "Workspace"}</span>
          <span aria-hidden="true" className="hidden text-border-strong min-[360px]:inline">/</span>
          <span className="hidden font-medium text-fg-muted min-[360px]:inline">Share</span>
        </div>
        <ThemeSwitch className="w-24 shrink-0 sm:w-28" />
      </header>
      <div className="relative isolate flex flex-1 items-center justify-center px-4 pt-8 pb-20 sm:pt-12 sm:pb-24">
        <article className="share-card w-full min-w-0 overflow-hidden rounded-2xl border border-hairline bg-panel wrap-anywhere">
          <fieldset
            id="controls"
            aria-label="Shared item"
            hidden={state._tag === "NoKey" || expired}
            disabled={busy}
            className={concealed || state._tag === "Unverified" ? "min-w-0 hidden!" : "min-w-0"}
          >
            {redeeming && (
              <PassphraseForm
                refused={"attempts" in state && state.attempts > 0}
                onOpen={actions.open}
                signIn={links.signIn}
                onSignIn={links.onSignIn}
              />
            )}
            <Reader
              hidden={!reader}
              grant={grant}
              item={reader ? shown : undefined}
              fileHref={links.fileHref ?? fileUrl}
              concealed={concealed}
              onDownload={actions.download}
            >
              {commenting && (
                <Composer
                  mode="comment"
                  value={draft}
                  onChange={setDraft}
                  onSubmit={() =>
                    void actions.comment(draft, shown._tag === "Document" ? shown.view?.revision : undefined).then(
                      (sent) => sent && setDraft("")
                    )}
                />
              )}
            </Reader>
            {drop && grant && (
              <FileDrop
                upload={upload}
                example={links.example}
                onChoose={actions.chooseFile}
                onSend={actions.sendFile}
                onDiscard={actions.discard}
              />
            )}
            {composer && (
              <Composer
                mode="upload"
                focus={!reader}
                value={text}
                onChange={setText}
                onSubmit={() => void actions.sendText(text).then((sent) => sent && setText(""))}
              />
            )}
            <div className="flex justify-center px-5 pb-5 has-[button[hidden]]:hidden">
              <Button
                type="button"
                variant="secondary"
                shape="rounded"
                size="lg"
                id="retry"
                hidden={state._tag !== "PreviewFailed"}
                onClick={actions.retryPreview}
              >
                <RefreshCwIcon />Retry preview
              </Button>
            </div>
          </fieldset>
          <section id="unavailable" className="px-6 pt-6 text-center">
            <Envelope>
              <Link2Off />
            </Envelope>
            <h1 ref={unavailable} tabIndex={-1} className="share-title mt-3">Link unavailable</h1>
          </section>
          <section id="recheck" className="grid gap-3 px-6 pt-6 text-center">
            <RefreshCwIcon className="mx-auto text-fg-muted" size={20} />
            <h1 className="share-title">Access check failed</h1>
          </section>
          <div className="share-notice">
            <p role="status" aria-atomic="true" id="message" className="text-[13px] leading-5 empty:hidden">
              {message}
            </p>
            <Button
              type="button"
              variant="secondary"
              shape="rounded"
              size="lg"
              id="pause"
              hidden={state._tag !== "Uploading" || state.progress.phase !== "uploading"}
              onClick={actions.pause}
            >
              <Pause />Pause upload
            </Button>
            <Button
              type="button"
              variant="secondary"
              shape="rounded"
              size="lg"
              id="verify"
              hidden={state._tag !== "Unverified"}
              onClick={actions.verify}
            >
              <RefreshCwIcon />Retry access check
            </Button>
          </div>
        </article>
      </div>
      <AccessFooter />
    </main>
  )
}
