/**
 * The intent page: the owner checks what another app handed over and picks the app that takes it.
 * @stability unstable
 * @since 0.0.1
 */
import type { IntentHandler } from "@envoyos/api/Intents"
import { AppArtwork } from "@envoyos/react-host/AppArtwork"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { ChevronRight } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Spinner } from "@envoyos/ui/spinner"
import { Cause, Exit, Option, Predicate } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, useState } from "react"

import { dispatchAtom, intentAtom } from "../atoms/intents.ts"
import { IntentSubject } from "../components/IntentSubject.tsx"
import { dispatchFailure, heading, unhandled } from "../model/intentCopy.ts"

type Outcome =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Sending"; readonly app: string; readonly key: string }
  | { readonly _tag: "Sent"; readonly app: string }
  | { readonly _tag: "Failed"; readonly message: string }

function Page({ title, text, children }: {
  readonly title: string
  readonly text?: string | undefined
  readonly children?: ReactNode
}) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center px-4 py-10 text-[13px] text-fg">
      <section className="grid w-full max-w-md gap-4 rounded-2xl bg-panel p-5 shadow-menu">
        <header className="grid gap-1">
          <h1 className="text-lg font-semibold tracking-tight text-balance text-ink">{title}</h1>
          {text && <p className="text-pretty text-fg-muted">{text}</p>}
        </header>
        {children}
      </section>
    </main>
  )
}

const home = <a className={buttonVariants({ variant: "secondary", className: "justify-self-start" })} href="/">
  Back to Home
</a>

/**
 * Intent `id`. Picking an open or edit handler goes to that app. Picking a share or capture handler sends the item and
 * says where it went.
 * @stability unstable
 * @category screens
 * @since 0.0.1
 */
export function IntentScreen({ id }: { readonly id: string }) {
  const result = useAtomValue(intentAtom(id))
  const reload = useAtomRefresh(intentAtom(id))
  const dispatch = useAtomSet(dispatchAtom(id), { mode: "promiseExit" })
  const [outcome, setOutcome] = useState<Outcome>({ _tag: "Idle" })

  if (result._tag === "Initial") {
    return (
      <Page title="Opening the request">
        <div role="status" className="grid gap-2">
          <span className="sr-only">Loading…</span>
          <SkeletonBox height={64} radius={12} />
          <SkeletonBox height={52} radius={12} />
        </div>
      </Page>
    )
  }

  const view = Option.getOrUndefined(AsyncResult.value(result))
  const error = result._tag === "Failure" ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  if (!view && Predicate.isTagged(error, "Forbidden")) {
    return (
      <Page title="Owner access required" text="Only the workspace owner can send items between apps.">
        {home}
      </Page>
    )
  }
  if (!view && !Predicate.isTagged(error, "Missing")) {
    return (
      <Page title="Couldn’t load the request" text="Check your connection and try again.">
        <Button variant="secondary" className="justify-self-start" onClick={reload}>Try again</Button>
      </Page>
    )
  }
  if (!view) {
    return (
      <Page title="This request isn’t available" text="It may have been removed. Go back to the app and try again.">
        {home}
      </Page>
    )
  }

  if (outcome._tag === "Sent") {
    return (
      <Page title={"Sent to " + outcome.app} text="You can close this page.">
        {home}
      </Page>
    )
  }

  if (view.state !== "open") {
    return (
      <Page
        title={view.state === "expired" ? "This request expired" : "This request was already sent"}
        text={view.state === "expired"
          ? "Go back to " + view.source.name + " and try again."
          : "You can close this page."}
      >
        {home}
      </Page>
    )
  }

  function pick(item: typeof IntentHandler.Type) {
    setOutcome({ _tag: "Sending", app: item.name, key: item.installation + item.handler })
    void dispatch({ installation: item.installation, handler: item.handler }).then((exit) => {
      if (Exit.isSuccess(exit)) {
        if (exit.value._tag === "Opened") return location.assign(exit.value.url)

        return setOutcome({ _tag: "Sent", app: exit.value.app })
      }

      const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause))
      const message = dispatchFailure(Predicate.hasProperty(error, "_tag") ? String(error._tag) : undefined, item.name)

      // A handler that is gone or refused, or a request that moved on, changes the list: read it again.
      if (!message || Predicate.isTagged(error, "Missing")) reload()
      setOutcome(message ? { _tag: "Failed", message } : { _tag: "Idle" })
    })
  }

  return (
    <Page title={heading(view)}>
      <IntentSubject subject={view.subject} />
      {view.handlers.length === 0 ?
        <p className="text-pretty text-fg-muted">{unhandled(view)}</p> :
        (
          <ul aria-label="Apps" className="divide-y divide-divider overflow-hidden rounded-xl shadow-hairline">
            {view.handlers.map((item) => {
              const sending = outcome._tag === "Sending" && outcome.key === item.installation + item.handler

              return (
                <li key={item.installation + item.handler}>
                  <Button
                    variant="unstyled"
                    size="custom"
                    className="flex min-h-13 w-full cursor-pointer items-center gap-3 px-3 py-2 text-start transition-colors hover:bg-hover active:bg-pressed disabled:pointer-events-none"
                    disabled={outcome._tag === "Sending" && !sending}
                    loading={sending}
                    onClick={() => pick(item)}
                  >
                    <span aria-hidden="true" className="grid size-8 shrink-0 overflow-hidden rounded-[9px]">
                      <AppArtwork id={item.app} name={item.name} src={item.icon} />
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="truncate font-medium text-ink">{item.title}</span>
                      <span className="truncate text-xs text-fg-muted">{item.name}</span>
                    </span>
                    {sending ? <Spinner /> : <ChevronRight size={16} className="shrink-0 text-icon" />}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      {outcome._tag === "Sending" && <p role="status" className="text-fg-muted">Sending to {outcome.app}…</p>}
      {outcome._tag === "Failed" && <p role="alert" className="text-danger-fg">{outcome.message}</p>}
      {home}
    </Page>
  )
}
