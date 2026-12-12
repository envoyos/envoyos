/**
 * Populate the same DOM targets as the live ceremonies without attaching their network handlers.
 *
 * @stability unstable
 * @since 0.0.1
 */

import { renderPairingReview } from "../../../auth/src/PairingReview"

/**
 * Never accept a real credential, navigate to a live share or submit a form from the catalog.
 *
 * @stability unstable
 * @category previews
 * @since 0.0.1
 */
export function bindExample(root: HTMLElement, state: string, open: (screen: string) => void) {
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

  if (root.querySelector("#redeem")) {
    target("redeem").hidden = state !== "share"
    const login = root.querySelector("a")!
    login.href = "/?preview=auth"
    login.removeAttribute("target")
  }

  if (state === "file") {
    visible("file")
    target("name").textContent = "Lake at dawn.txt"
    target("preview").textContent = "Remember the little station beside the lake."
    visible("save")
    target("save").setAttribute("href", "data:text/plain,Remember%20the%20little%20station%20beside%20the%20lake.")
    target("save").setAttribute("download", "Lake at dawn.txt")
  }
  if (state === "text") {
    target("preview").textContent = "Meet at the north entrance at 10."
    visible("download")
  }
  if (state === "drop" || state === "uploading") visible("drop")
  if (state === "uploading") {
    target("controls").setAttribute("disabled", "")
    visible("transfer")
    target("transfer").setAttribute("value", "0.64")
    status.textContent = "Uploading · 64%"
  }
  if (state === "upload") visible("upload")
  if (state === "empty") status.textContent = "This collection is empty."
  if (state === "expired") {
    target("controls").hidden = true
    status.textContent = "Access failed. Check your link, sign-in and passphrase."
  }

  const events = new AbortController()
  const { signal } = events

  root.addEventListener("submit", (event) => {
    event.preventDefault()
    if (event.target instanceof HTMLFormElement && event.target.id === "redeem") return open("file")

    status.textContent = "Preview only. Nothing was sent."
  }, { signal })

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
    discard: "drop"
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
