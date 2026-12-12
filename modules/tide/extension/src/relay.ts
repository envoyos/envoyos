// The relay's entry: runs in the extension's isolated world on X at document_start. Opens the private channel to the
// hook, watches what is on screen and done, and hands everything to the background. Responses go at once; the rest
// every ten seconds and when the tab is hidden or left.
import type { PageRecord } from "./capture/PageRecord.ts"
import { CHANNEL_KEY } from "./page/Channel.ts"
import { viewerHandleOf, watchInterface } from "./page/Interface.ts"
import { watchSeen } from "./page/Seen.ts"
import type { Captured } from "./shared/Messages.ts"

const FLUSH_MS = 10_000

const pending: Array<PageRecord> = []

const send = (records: ReadonlyArray<PageRecord>) => {
  if (records.length === 0) return
  const message: Captured = { type: "captured", records, viewerHandle: viewerHandleOf(document) }
  // A background restarting (an update, a reload) can drop a message: capturing never interrupts X for it.
  chrome.runtime.sendMessage(message).catch(() => {
    reportError(new Error("Tide background unavailable. Reload the tab to reconnect."))
  })
}

const channel = new MessageChannel()
channel.port1.onmessage = (event: MessageEvent<PageRecord>) => {
  if (event.data.kind === "response") send([event.data])
  else pending.push(event.data)
}
window.postMessage({ [CHANNEL_KEY]: true }, location.origin, [channel.port2])

const start = () => {
  const seen = watchSeen(document)
  watchInterface(document, (record) => pending.push(record))

  const flush = () => {
    const posts = seen.take()
    if (posts.length > 0) pending.push({ kind: "seen", posts })
    send(pending.splice(0))
  }
  setInterval(flush, FLUSH_MS)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return
    seen.leave()
    flush()
  })
  window.addEventListener("pagehide", () => {
    seen.leave()
    flush()
  })
}

if (document.documentElement === null) document.addEventListener("DOMContentLoaded", start, { once: true })
else start()
