/**
 * Entry program of the sandboxed player frame. `WallpaperFrame` serializes {@link player} with its source text, so
 * the function must reference nothing outside its body and receives the loader and installer as arguments.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { installPlayer } from "./Lifecycle.ts"
import type { mount } from "./Loader.ts"

/**
 * Waits for the host's port, removes the APIs that would give package code a fresh realm or a network channel,
 * and mounts the package. Any error or unhandled rejection reports `error` on the port.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function player(load: typeof mount, install: typeof installPlayer) {
  function receive(event: MessageEvent) {
    if (event.source !== parent || self.origin !== "null" || !event.ports[0]) return
    window.removeEventListener("message", receive)

    const port = event.ports[0]
    const fail = () => port.postMessage("error")
    window.addEventListener("error", fail, true)
    window.addEventListener("unhandledrejection", fail)
    const seal = (target: object, key: string) =>
      Object.defineProperty(target, key, { value: undefined, configurable: false, writable: false })
    for (const key of ["RTCPeerConnection", "webkitRTCPeerConnection", "RTCDataChannel"]) seal(window, key)

    // The frame policy stops URL frames and workers, but a srcdoc frame needs no request and would hand package
    // code a fresh realm with the constructors above. Remove nested frames before they load, in shadow trees too,
    // and remove the parsers that build shadow trees without attachShadow.
    const roots: Array<Document | ShadowRoot> = [document]
    const nested = "iframe,frame,object,embed,fencedframe"
    const guard = new MutationObserver(() => {
      for (const root of roots) for (const tag of root.querySelectorAll(nested)) tag.remove()
    })
    const attach = Element.prototype.attachShadow
    Object.defineProperty(Element.prototype, "attachShadow", {
      configurable: false,
      writable: false,
      value(this: Element, init: ShadowRootInit) {
        const root = attach.call(this, init)
        roots.push(root)
        guard.observe(root, { childList: true, subtree: true })

        return root
      }
    })
    for (const key of ["write", "writeln", "open"]) seal(Document.prototype, key)
    seal(Element.prototype, "setHTMLUnsafe")
    seal(ShadowRoot.prototype, "setHTMLUnsafe")
    seal(Document, "parseHTMLUnsafe")
    guard.observe(document, { childList: true, subtree: true })

    load(event.data, port, install).catch(fail)
  }
  window.addEventListener("message", receive)
}
