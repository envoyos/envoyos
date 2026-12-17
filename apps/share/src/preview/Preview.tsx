/**
 * Local share scenarios without live credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { PreviewPanel } from "@envoyos/react-host/Preview"
import { useLayoutEffect, useRef } from "react"

import { ShareScreen } from "../features/share/screens/ShareScreen.tsx"

/**
 * Available states in the preview panel.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const scenarios = {
  share: "Passphrase",
  file: "Download",
  text: "Text preview",
  document: "Document review",
  drop: "Upload file",
  uploading: "Upload progress",
  upload: "Send text",
  empty: "Empty collection",
  expired: "Expired link"
} as const

/**
 * Render sample data without mounting the account or share client.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Preview({ scenario }: { scenario: string }) {
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => bindExample(content.current!, scenario), [scenario])

  return (
    <>
      <div ref={content}>
        <ShareScreen />
      </div>
      <PreviewPanel app="Share" scenarios={scenarios} state={scenario} />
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

  target("redeem").hidden = state !== "share"
  const login = root.querySelector("#redeem a")
  login?.removeAttribute("href")
  login?.removeAttribute("target")

  if (state === "file") {
    visible("file")
    target("name").textContent = "Project notes.txt"
    target("preview").textContent = "Review the release checklist before Friday."
    visible("save")
    target("save").setAttribute("href", "data:text/plain,Review%20the%20release%20checklist%20before%20Friday.")
    target("save").setAttribute("download", "Project notes.txt")
  }
  if (state === "document") {
    target("shared-title").textContent = "Trip itinerary"
    visible("version")
    target("version").textContent = "Published copy"
    target("preview").textContent = "Meet at the station at 10. We’ll take the train to the coast."
    visible("comment")
  }
  if (state === "text") {
    target("preview").textContent = "Meet at the north entrance at 10."
    visible("download")
  }
  if (state === "drop" || state === "uploading") visible("drop")
  if (state === "uploading") {
    target("controls").setAttribute("disabled", "")
    visible("pause")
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

  target("pause").addEventListener("click", () => {
    target("pause").hidden = true
    target("controls").removeAttribute("disabled")
    target("send-label").textContent = "Resume upload"
    visible("discard")
    status.textContent = "Upload paused. Resume with the same file or discard it."
  }, { signal })
  target("discard").addEventListener("click", () => open("drop"), { signal })
  target("download").addEventListener("click", () => {
    status.textContent = "Preview only. Nothing was downloaded."
  }, { signal })

  return () => events.abort()
}
