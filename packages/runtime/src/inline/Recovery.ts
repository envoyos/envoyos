/**
 * Asset recovery for built pages. `Assets` writes {@link recovery} to a versioned script with its source text, so
 * the function must reference nothing outside its body.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Reveals the launch logo once it loads, and handles a failed lazy chunk. A page with no edits reloads once a
 * minute at most when the server reports a newer release. Otherwise it shows a notice with a refresh button.
 * Drafts never move to storage, so only a confirmed release change triggers an unattended reload.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function recovery() {
  const release = document.querySelector<HTMLMetaElement>("meta[name=\"asset-release\"]")?.content
  const logo = document.querySelector<HTMLImageElement>("[data-launch] img")
  if (logo) {
    const reveal = () => {
      if (logo.naturalWidth) logo.dataset.ready = ""
    }
    logo.addEventListener("load", reveal, { once: true })
    reveal()
  }
  let edited = false
  let pending = false
  const mark = () => {
    edited = true
  }
  addEventListener("input", mark, true)
  addEventListener("change", mark, true)
  addEventListener("vite:preloadError", async (event) => {
    event.preventDefault()
    if (pending) return
    pending = true
    try {
      const response = await fetch("/", {
        method: "HEAD",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000)
      })
      const next = response.headers.get("X-Asset-Release")
      if (
        response.ok && next && next !== release && !edited &&
        Date.now() - Number(sessionStorage.getItem("asset-reload")) > 60000
      ) {
        sessionStorage.setItem("asset-reload", String(Date.now()))
        location.reload()
        return
      }
    } catch {
      // Offline or storage unavailable. Leave the current document in place.
    }
    const notice = document.createElement("aside")
    notice.role = "alert"
    notice.style.cssText =
      "position:fixed;bottom:12px;left:12px;right:12px;z-index:2147483647;background:#19191c;color:white;padding:16px;border-radius:12px;font:14px system-ui"
    notice.textContent = "This view could not load. Check your connection and save any edits before refreshing. "
    const retry = document.createElement("button")
    retry.textContent = "Refresh"
    retry.onclick = async () => {
      retry.disabled = true
      try {
        const response = await fetch("/", {
          method: "HEAD",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(5000)
        })
        if (!response.ok) throw new Error("Refresh check failed")
        if (!edited || confirm("Refresh and discard unsaved edits?")) location.reload()
      } catch {
        retry.textContent = "Offline. Try again"
      } finally {
        retry.disabled = false
      }
    }
    notice.append(retry)
    document.body.append(notice)
  })
}
