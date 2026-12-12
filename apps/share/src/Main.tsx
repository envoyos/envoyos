/**
 * Local scenarios for the share host. Preview never starts the live client.
 * @stability unstable
 * @since 0.0.1
 */
import "@envoyos/ui/system.css"
import { PreviewPanel, previewState } from "@envoyos/ui/preview"
import { initializeTheme } from "@envoyos/ui/theme"
import { Effect } from "effect"
import { useLayoutEffect, useRef } from "react"
import { createRoot } from "react-dom/client"

import { Screen } from "./Screen.tsx"

initializeTheme()

const scenarios = {
  share: "Passphrase",
  file: "Download",
  text: "Text preview",
  drop: "Upload file",
  uploading: "Upload progress",
  upload: "Send text",
  empty: "Empty collection",
  expired: "Expired link"
} as const

const state = previewState("share", scenarios)

if (state) {
  createRoot(document.getElementById("root")!).render(<Preview scenario={state} />)
} else if (import.meta.env.DEV && location.hostname === "localhost") {
  createRoot(document.getElementById("root")!).render(
    <main className="grid min-h-dvh place-items-center">
      <a href="?preview">Preview Share</a>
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
  const login = root.querySelector("a")!
  login.removeAttribute("href")
  login.removeAttribute("target")

  if (state === "file") {
    visible("file")
    target("name").textContent = "Project notes.txt"
    target("preview").textContent = "Review the release checklist before Friday."
    visible("save")
    target("save").setAttribute("href", "data:text/plain,Review%20the%20release%20checklist%20before%20Friday.")
    target("save").setAttribute("download", "Project notes.txt")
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

  target("download").addEventListener("click", () => {
    status.textContent = "Preview only. Nothing was downloaded."
  }, { signal })

  return () => events.abort()
}
