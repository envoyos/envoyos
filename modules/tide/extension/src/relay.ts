// The relay's entry: runs in the extension's isolated world on X at document_start. Opens the private channel to the
// hook, watches what is on screen and done, and hands everything to the background. Responses go at once; the rest
// every ten seconds and when the tab is hidden or left.
import type { PageRecord } from "./capture/PageRecord.ts"
import { CHANNEL_KEY } from "./page/Channel.ts"
import { viewerHandleOf, watchInterface } from "./page/Interface.ts"
import { watchSeen } from "./page/Seen.ts"
import { ask, type Captured } from "./shared/Messages.ts"

const FLUSH_MS = 10_000

const lifetime = new AbortController()

const pending: Array<PageRecord> = []

const stop = () => {
  lifetime.abort()
  channel.port1.close()
  pending.length = 0
}

const send = (records: ReadonlyArray<PageRecord>) => {
  if (records.length === 0 || lifetime.signal.aborted) return
  if (!chrome.runtime?.id) return stop()
  const message: Captured = { type: "captured", records, viewerHandle: viewerHandleOf(document) }
  // A background restarting (an update, a reload) can drop a message: capturing never interrupts X for it.
  void ask(message).catch(() => {
    if (!chrome.runtime?.id) return stop()

    window.console.warn("tide could not deliver a capture to the extension")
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
  const { signal } = lifetime
  watchInterface(document, (record) => pending.push(record), signal)

  const flush = () => {
    if (!chrome.runtime?.id) return stop()
    const posts = seen.take()
    if (posts.length > 0) pending.push({ kind: "seen", posts })
    send(pending.splice(0))
  }
  const timer = setInterval(flush, FLUSH_MS)
  signal.addEventListener("abort", () => {
    clearInterval(timer)
    seen.disconnect()
  }, { once: true })

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return
    seen.leave()
    flush()
  }, { signal })
  window.addEventListener("pagehide", () => {
    seen.leave()
    flush()
  }, { signal })
}

if (document.documentElement === null) document.addEventListener("DOMContentLoaded", start, { once: true })
else start()
