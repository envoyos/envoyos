/**
 * Entry program of the frame document Home serves by URL. `WallpaperFrame` serializes {@link frame} with its source
 * text, so the function must reference nothing outside its body.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Waits for the host's port, then loads the player into a nested `allow-scripts` frame and relays its messages.
 *
 * A sandboxed document can navigate itself. Its parent's frame-src blocks that request, and the second load
 * reports "navigated" so Home can turn the package off. Keep the parent free of package code and never
 * interpolate any package bytes into srcdoc.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function frame({ interactive, player }: { readonly interactive: boolean; readonly player: string }) {
  function receive(event: MessageEvent) {
    if (event.source !== parent || self.origin !== "null" || !event.ports[0]) return
    window.removeEventListener("message", receive)

    const child = document.createElement("iframe")
    child.sandbox = "allow-scripts"
    if (interactive) child.title = "Widget content"
    else {
      child.tabIndex = -1
      child.inert = true
    }
    child.referrerPolicy = "no-referrer"
    child.style.cssText = "display:block;width:100%;height:100%;border:0;pointer-events:" +
      (interactive ? "auto" : "none")

    const port = event.ports[0]
    const channel = new MessageChannel()
    channel.port1.onmessage = ({ data }) => {
      if (data === "ready" || data === "error") port.postMessage(data)
    }
    port.onmessage = ({ data }) => channel.port1.postMessage(data)
    child.onload = () => {
      child.onload = () => port.postMessage("navigated")
      child.contentWindow?.postMessage(event.data, "*", [channel.port2])
    }
    child.srcdoc = player
    document.body.append(child)
  }
  window.addEventListener("message", receive)
}
