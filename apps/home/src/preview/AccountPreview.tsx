/**
 * Local account scenarios without live credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { PreviewPanel } from "@envoyos/react-host/Preview"
import { useLayoutEffect, useRef } from "react"

import { useAccessOptions } from "../features/account/components/AccessOption.tsx"
import { renderPairingReview } from "../features/account/components/PairingReview.ts"
import { renderRecoveryCodes } from "../features/account/components/RecoveryCodes.tsx"
import { unavailableCopy } from "../features/account/identity.ts"
import { AccountScreen } from "../features/account/screens/AccountScreen.tsx"

/**
 * Available states in the preview panel.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const scenarios = {
  auth: "Sign in",
  setup: "Set up workspace",
  invite: "Join a workspace",
  invitation: "Email verification",
  recover: "Recover access",
  passkeys: "Manage access",
  pairing: "Pair device",
  codes: "Recovery codes",
  denied: "Verification failed",
  limited: "Too many attempts",
  unavailable: "Server busy",
  signed: "Signed in"
} as const

/**
 * Render sample data without mounting the account or share client.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Preview({ scenario }: { scenario: string }) {
  const content = useRef<HTMLDivElement>(null)
  const options = useAccessOptions(scenario)

  useLayoutEffect(() => bindExample(content.current!, scenario), [scenario])

  return (
    <>
      <div ref={content}>
        <AccountScreen
          options={options}
          setup={scenario === "setup" ? "browser" : undefined}
          onSubmit={(_, form) => {
            const action = form.dataset.password
            openExample(!action || action === "recover" ? "codes" : "signed")
          }}
          onReplaceCodes={() => openExample("codes")}
        />
      </div>
      <PreviewPanel app="Account" scenarios={scenarios} state={scenario} />
    </>
  )
}

function openExample(next: string) {
  location.assign("?preview=" + next)
}

function bindExample(root: HTMLElement, state: string) {
  const target = (id: string) => root.querySelector<HTMLElement>("#" + id)!
  const visible = (id: string) => {
    target(id).hidden = false
  }
  const status = target("status")

  for (const field of root.querySelectorAll<HTMLInputElement>("input:not([type=radio])")) {
    if (field.type !== "file" && field.id !== "owner-name" && field.id !== "workspace-name") field.readOnly = true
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
    const examples = Array.from({ length: 8 }, (_, i) => `preview-0${i + 1}-abcdefghijklmnopqrstuvwxyz-ABCDEF`)
    renderRecoveryCodes(target("codes"), examples)
  }
  if (state === "denied") {
    status.dataset.error = "true"
    status.textContent = "Unable to verify access. Check your credentials and try again."
  }
  if (state === "limited" || state === "unavailable") {
    status.dataset.error = "true"
    status.textContent = unavailableCopy({ _tag: state === "limited" ? "RateLimited" : "Unavailable" }) ?? ""
  }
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
    guest: "signed",
    claim: "signed",
    continue: "signed",
    "verify-pairing": "pairing",
    inspect: "pairing",
    approve: "signed",
    "cancel-review": "auth",
    "check-proof": "invite",
    add: "signed"
  }

  root.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null
    if (
      !button || button.classList.contains("access-trigger") || button.type === "submit" ||
      button.closest("[aria-label=\"Theme\"]")
    ) return

    const next = destinations[button.dataset.mode ?? button.id]
    if (next) openExample(next)
    else if (button.id) status.textContent = "Preview only. Nothing was sent."
  }, { signal })

  return () => events.abort()
}
