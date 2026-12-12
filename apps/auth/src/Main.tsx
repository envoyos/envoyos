/**
 * Local scenarios for the auth host. Preview never starts the live client.
 * @stability unstable
 * @since 0.0.1
 */
import "@envoyos/ui/system.css"
import { PreviewPanel, previewState } from "@envoyos/ui/preview"
import { initializeTheme } from "@envoyos/ui/theme"
import { Effect } from "effect"
import { useLayoutEffect, useRef } from "react"
import { createRoot } from "react-dom/client"

import { renderPairingReview } from "./PairingReview.ts"
import { Screen } from "./Screen.tsx"

initializeTheme()

const scenarios = {
  auth: "Sign in",
  setup: "Enroll or recover",
  invitation: "Email verification",
  passkeys: "Manage access",
  pairing: "Pair device",
  codes: "Recovery codes",
  revoke: "Revoke access",
  denied: "Verification failed",
  signed: "Signed in"
} as const

const state = previewState("auth", scenarios)

if (state) {
  createRoot(document.getElementById("root")!).render(<Preview scenario={state} />)
} else if (import.meta.env.DEV && location.hostname === "localhost") {
  createRoot(document.getElementById("root")!).render(
    <main className="grid min-h-dvh place-items-center">
      <a href="?preview">Preview Account</a>
    </main>
  )
} else {
  Effect.runFork(Effect.promise(() => import("./Browser.ts")))
}

function Preview({ scenario }: { scenario: string }) {
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => bindExample(content.current!, scenario), [scenario])

  return (
    <>
      <div ref={content}>
        <Screen />
      </div>
      <PreviewPanel app="Account" scenarios={scenarios} state={scenario} />
    </>
  )
}

function bindExample(root: HTMLElement, state: string) {
  const open = (next: string) => location.assign("?preview=" + next)
  const target = (id: string) => root.querySelector<HTMLElement>("#" + id)!
  const visible = (id: string) => {
    target(id).hidden = false
  }
  const status = root.querySelector<HTMLElement>("[role=\"status\"]")!

  for (const field of root.querySelectorAll<HTMLInputElement>("input:not([type=radio])")) {
    if (field.type !== "file") field.readOnly = true
  }

  if (state === "setup" || state === "passkeys" || state === "pairing") {
    target(state + "-options").setAttribute("open", "")
  }

  if (state === "pairing") {
    renderPairingReview(target("request"), "DEMO-ONLY", "Preview", {
      label: "Studio laptop",
      kind: "terminal",
      app: "system",
      actions: ["inspect"],
      resource: null,
      pairUntil: Date.UTC(2026, 11, 12, 12, 30)
    })
    status.textContent = "Approve only if you requested this pairing."
    visible("approve")
  }

  if (state === "invitation") visible("invitation-proof")
  if (state === "codes") {
    visible("backup")
    target("codes").textContent = "example-01\nexample-02\nexample-03"
  }
  if (state === "revoke") {
    visible("review")
    target("target").textContent = "Studio laptop · read-only access"
  }
  if (state === "denied") status.textContent = "Unable to verify access. Check your credentials and try again."
  if (state === "signed") {
    visible("account")
    status.textContent = "Signed in."
  }

  const events = new AbortController()
  const { signal } = events
  const destinations: Record<string, string> = {
    login: "signed",
    logout: "auth",
    recover: "codes",
    bootstrap: "codes",
    guest: "invitation",
    claim: "invitation",
    codes: "codes",
    continue: "signed",
    inspect: "pairing",
    approve: "signed",
    "cancel-review": "auth",
    "check-proof": "signed",
    revoke: "auth",
    add: "signed"
  }

  root.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null
    if (!button || button.type === "submit" || button.closest("[aria-label=\"Theme\"]")) return

    const next = destinations[button.dataset.mode ?? button.id]
    if (next) open(next)
    else if (button.id) status.textContent = "Preview only. Nothing was sent."
  }, { signal })

  return () => events.abort()
}
