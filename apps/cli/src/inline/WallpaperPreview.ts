/**
 * Controls of the local wallpaper preview page. `wallpaper/Preview.ts` serializes {@link wallpaperPreview} with its
 * source text, so the function must reference nothing outside its body.
 *
 * @stability unstable
 * @since 0.0.1
 */

interface Field {
  readonly type?: string
  readonly default?: unknown
}

interface Project {
  readonly manifest: { readonly name: string; readonly entry: string; readonly settings?: Record<string, Field> }
  readonly assets: ReadonlyArray<readonly [string, string]>
}

/**
 * Loads the project from the preview server into the sandboxed `/frame` document, wires pause, theme and frame
 * rate controls, and reloads the page when the project's files change.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export async function wallpaperPreview() {
  const frame = document.querySelector("iframe")!
  const status = document.querySelector("#status")!
  const [pause, theme] = document.querySelectorAll("button")
  const rate = document.querySelector("select")!
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  let paused = false, dark = matchMedia("(prefers-color-scheme: dark)").matches
  const bridge = new MessageChannel()
  const load = async (url: string) => {
    const result = await fetch(url)
    if (!result.ok) throw new Error(await result.text())
    return result.json()
  }
  const version = await load("/version")
  async function check() {
    try {
      if (version !== await load("/version")) location.reload()
    } catch {
      status.textContent = "Waiting for project files"
    }
    setTimeout(check, 1200)
  }
  void check()
  try {
    const { manifest, assets }: Project = await load("/project")
    const files = new Map(
      assets.map(([path, content]) => [path, new Blob([Uint8Array.from(atob(content), (char) => char.charCodeAt(0))])])
    )
    const fields = Object.entries(manifest.settings || {})
    const settings = Object.fromEntries(fields.map(([key, field]) => [key, field.default]))
    const images = fields.filter(([, field]) => field.type === "image").map(([key]) => key)
    const options = () => ({
      paused: paused || document.hidden || reduced.matches,
      dark,
      fps: Number(rate.value),
      speed: 100,
      settings,
      images
    })
    const update = () => bridge.port1.postMessage(options())
    bridge.port1.onmessage = ({ data }) =>
      status.textContent = data === "ready" ? manifest.name : "Wallpaper failed to load"
    frame.onload = () =>
      frame.contentWindow?.postMessage({ files, entry: manifest.entry, options: options() }, "*", [bridge.port2])
    frame.src = "/frame"
    pause.onclick = () => {
      paused = !paused
      pause.textContent = paused ? "Resume" : "Pause"
      update()
    }
    theme.onclick = () => {
      dark = !dark
      update()
    }
    rate.onchange = update
    document.addEventListener("visibilitychange", update)
    reduced.addEventListener("change", update)
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error)
  }
}
