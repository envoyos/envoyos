/**
 * Local share scenarios without live credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { PreviewPanel } from "@envoyos/react-host/Preview"
import { useLayoutEffect, useRef } from "react"

import { scanLimit, showCollection, showFileInfo, uploadFailure } from "../features/share/presentation.ts"
import { ShareScreen } from "../features/share/screens/ShareScreen.tsx"

/** @internal */
export const scenarios = {
  share: "Passphrase",
  file: "Download",
  text: "Text preview",
  document: "Document review",
  collection: "Collection",
  drop: "Upload file",
  uploading: "Upload progress",
  unscannable: "File too large to scan",
  upload: "Send text",
  empty: "Empty collection",
  expired: "Expired link",
  retry: "Access check"
} as const

const notes = `Release checklist

Review the release checklist before Friday.

1. Check the onboarding flow on mobile.
2. Confirm the support links in the welcome email.
3. Send the final release notes to the team.`

const sample = (name: string, text: string) => ({
  name,
  href: "data:text/plain;charset=utf-8," + encodeURIComponent(text)
})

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
      <div key={scenario} ref={content}>
        <ShareScreen example={scenario === "uploading" ? new File([notes], "Project notes.txt") : undefined} />
      </div>
      <PreviewPanel app="Share" scenarios={scenarios} state={scenario} />
    </>
  )
}

function bindExample(root: HTMLElement, state: string) {
  const open = (next: string) => location.assign("?preview=" + next)
  const target = (id: string) => root.querySelector<HTMLElement>("#" + id)!
  const controls = root.querySelector<HTMLFieldSetElement>("#controls")!
  const transfer = root.querySelector<HTMLProgressElement>("#transfer")!
  const message = target("message")
  const events = new AbortController()
  const { signal } = events

  target("redeem").hidden = state !== "share"
  const login = root.querySelector<HTMLAnchorElement>("#redeem a")
  if (login) {
    login.href = "?preview=share"
    login.removeAttribute("target")
    login.addEventListener("click", (event) => {
      event.preventDefault()
      message.textContent = "You can open this sample without signing in."
    }, { signal })
  }

  if (["file", "document", "text"].includes(state)) {
    target("reader").hidden = false
    target("version").textContent = "Fixed version"
  }

  if (state === "file") {
    const file = sample("Project notes.txt", notes)

    showFileInfo({ name: file.name, bytes: new Blob([notes]).size }, file.href)
    target("preview").textContent = notes
  }

  if (state === "document") {
    target("name").textContent = "Trip itinerary"
    target("preview").textContent =
      "Meet at the station at 10. We’ll take the train to the coast.\n\nBring a light jacket for the walk back along the beach."
    target("comment").hidden = false
  }

  if (state === "text") {
    target("preview").textContent = "Meet at the north entrance at 10."
    target("download").hidden = false
  }

  if (state === "collection" || state === "empty") {
    showCollection(
      state === "empty" ? [] : [
        sample("Project notes.txt", notes),
        sample("Agenda.txt", "Review the release checklist."),
        sample("Contacts.txt", "Contact the project owner for an invitation.")
      ],
      true
    )
  }

  if (state === "upload") target("upload").hidden = false
  if (state === "expired") {
    controls.hidden = true
    message.textContent = "Access ended. Ask the owner for a new link."
  }

  if (state === "retry") {
    controls.classList.add("hidden!")
    target("verify").hidden = false
    message.textContent = "Couldn’t verify access. Check your connection and try again."
    target("verify").addEventListener("click", () => open("file"), { signal })
  }

  if (state === "unscannable") {
    target("drop").hidden = false
    message.textContent = uploadFailure("PayloadTooLarge")
  }

  if (state === "uploading" || state === "drop") {
    target("drop").hidden = false
    let timer: number | undefined
    const stop = () => {
      window.clearInterval(timer)
      target("pause").hidden = true
      controls.disabled = false
    }
    const progress = (percent: number) => {
      controls.disabled = true
      target("pause").hidden = false
      transfer.hidden = false
      transfer.value = percent / 100
      message.textContent = "Uploading " + percent + "%"
    }

    if (state === "uploading") progress(64)
    signal.addEventListener("abort", stop)
    target("source").addEventListener("change", () => {
      transfer.hidden = true
      target("send-label").textContent = "Send file"
      message.textContent = ""
    }, { signal })
    target("drop").addEventListener("submit", (event) => {
      event.preventDefault()
      const selected = root.querySelector<HTMLInputElement>("#source")!.files?.[0]
      let percent = transfer.hidden ? 0 : Math.round(transfer.value * 100)

      progress(percent)
      timer = window.setInterval(() => {
        percent += 4
        if (percent < 100) return progress(percent)

        stop()
        transfer.hidden = true
        target("discard").hidden = true
        target("send-label").textContent = "Send file"
        root.querySelector<HTMLFormElement>("#drop")!.reset()
        // The preview scans every file, as an installation with a scanner configured does.
        message.textContent = selected && selected.size > scanLimit
          ? uploadFailure("PayloadTooLarge")
          : "Preview complete. No file was sent."
      }, 150)
    }, { signal })
    target("pause").addEventListener("click", () => {
      stop()
      target("send-label").textContent = "Resume upload"
      target("discard").hidden = false
      message.textContent = "Upload paused. Resume with the same file or discard it."
    }, { signal })
    target("discard").addEventListener("click", () => open("drop"), { signal })
  }

  root.addEventListener("submit", (event) => {
    if (event.defaultPrevented) return
    event.preventDefault()
    if (event.target instanceof HTMLFormElement && event.target.id === "redeem") return open("file")

    if (event.target instanceof HTMLFormElement) event.target.reset()

    message.textContent = "Preview only. Nothing was sent."
  }, { signal })

  target("download").addEventListener("click", () => {
    const link = document.createElement("a")

    link.href = sample("shared.txt", target("preview").textContent).href
    link.download = "shared.txt"
    link.click()
  }, { signal })

  return () => events.abort()
}
