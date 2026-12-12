// The made-up storage draft images upload to: `XMLHttpRequest`s to the mock's upload URLs never leave the tab. The file
// is read into a data URL, so the image survives a reload with the rest of the tab's changes, and progress is reported
// in a few steps as a real upload would.
import { UPLOAD_PREFIX } from "./server/suggestions.ts"
import type { PreviewStore } from "./store.ts"

const STEPS = 5
const STEP_MS = 150

// Answers one upload: the file kept as a data URL, then progress in steps, then success.
const answer = (store: PreviewStore, request: XMLHttpRequest, mediaId: string, file: Blob) => {
  const reader = new FileReader()
  reader.onload = () => {
    store.update((world) => world.media.set(mediaId, String(reader.result)))
    let step = 0
    const tick = () => {
      step++
      request.upload.onprogress?.call(
        request,
        new ProgressEvent("progress", { lengthComputable: true, loaded: step, total: STEPS })
      )
      if (step < STEPS) return void setTimeout(tick, STEP_MS)
      Object.defineProperty(request, "status", { configurable: true, value: 200 })
      request.onload?.(new ProgressEvent("load"))
    }
    setTimeout(tick, STEP_MS)
  }
  reader.readAsDataURL(file)
}

export const fakeUploads = (store: PreviewStore) => {
  const open = XMLHttpRequest.prototype.open
  const send = XMLHttpRequest.prototype.send
  const target = new WeakMap<XMLHttpRequest, string>()

  XMLHttpRequest.prototype.open = function(
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    ...rest: Array<unknown>
  ) {
    const path = new URL(url, window.location.href).pathname
    if (method === "PUT" && path.startsWith(UPLOAD_PREFIX)) target.set(this, path.slice(UPLOAD_PREFIX.length))
    return (open as (...args: Array<unknown>) => void).call(this, method, url, ...rest)
  }

  XMLHttpRequest.prototype.send = function(this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const mediaId = target.get(this)
    if (mediaId === undefined || !(body instanceof Blob)) return send.call(this, body)
    answer(store, this, mediaId, body)
  }
}
