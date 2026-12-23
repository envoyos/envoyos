/**
 * The intent page: the owner checks what another app handed over and picks the app that takes it.
 * @stability unstable
 * @since 0.0.1
 */
import type { IntentHandler } from "@envoyos/api/Intents"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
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

function Page({ title, children }: { readonly title: string; readonly children?: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-[10vh] text-fg">
      <section className="grid w-full max-w-md gap-5 rounded-3xl bg-panel p-6 shadow-menu">
        <h1 className="text-xl font-semibold text-balance">{title}</h1>
        {children}
      </section>
    </main>
  )
}

const home = <a className="text-sm text-accent underline" href="/">Back to Home</a>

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
        <p role="status" className="text-sm text-fg-muted">Loading…</p>
      </Page>
    )
  }

  const view = Option.getOrUndefined(AsyncResult.value(result))
  const error = result._tag === "Failure" ? Option.getOrUndefined(Cause.findErrorOption(result.cause)) : undefined
  if (!view && Predicate.isTagged(error, "Forbidden")) {
    return (
      <Page title="Owner access required">
        <p className="text-sm text-fg-muted">Only the workspace owner can send items between apps.</p>
        {home}
      </Page>
    )
  }
  if (!view && !Predicate.isTagged(error, "Missing")) {
    return (
      <Page title="Couldn’t load the request">
        <p className="text-sm text-fg-muted">Check the connection and try again.</p>
        <Button variant="secondary" onClick={reload}>Retry</Button>
      </Page>
    )
  }
  if (!view) {
    return (
      <Page title="This request isn’t available">
        <p className="text-sm text-fg-muted">It may have been removed. Go back to the app and try again.</p>
        {home}
      </Page>
    )
  }

  if (outcome._tag === "Sent") {
    return (
      <Page title={"Sent to " + outcome.app}>
        <p className="text-sm text-fg-muted">{outcome.app} has it now. You can close this page.</p>
        {home}
      </Page>
    )
  }

  if (view.state !== "open") {
    return (
      <Page title={view.state === "expired" ? "This request expired" : "This request was already sent"}>
        <p className="text-sm text-fg-muted">
          {view.state === "expired" ? "Go back to " + view.source.name + " and try again." : "You can close this page."}
        </p>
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
        <p className="text-sm text-fg-muted">{unhandled(view)}</p> :
        (
          <ul aria-label="Apps" className="grid gap-2">
            {view.handlers.map((item) => (
              <li key={item.installation + item.handler}>
                <Button
                  variant="secondary"
                  className="w-full justify-between"
                  disabled={outcome._tag === "Sending" && outcome.key !== item.installation + item.handler}
                  loading={outcome._tag === "Sending" && outcome.key === item.installation + item.handler}
                  onClick={() => pick(item)}
                >
                  <span>{item.title}</span>
                  <span className="text-xs font-normal text-fg-muted">{item.name}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      {outcome._tag === "Sending" && <p role="status" className="text-sm text-fg-muted">Sending to {outcome.app}…</p>}
      {outcome._tag === "Failed" && <p role="alert" className="text-sm text-danger">{outcome.message}</p>}
      {home}
    </Page>
  )
}
