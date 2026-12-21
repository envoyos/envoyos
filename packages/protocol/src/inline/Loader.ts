/**
 * Loads a web wallpaper or widget package into the sandboxed player frame. `WallpaperFrame` serializes {@link mount}
 * with its source text, so the function must reference nothing outside its body and receives the player installer
 * as an argument.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { installPlayer, PlayerOptions } from "./Lifecycle.ts"

/**
 * The package the host posts to the player frame.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Payload {
  readonly files: ReadonlyMap<string, Blob>
  readonly entry: string
  readonly options: PlayerOptions
}

/**
 * Rewrites the package's relative script, stylesheet and media references to blob URLs, builds an import map,
 * replaces the document with the entry page, runs its scripts in order and reports `ready` on the port.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export async function mount({ files, entry, options }: Payload, port: MessagePort, install: typeof installPlayer) {
  const base = "https://wallpaper.invalid"
  const path = (name: string, from: string) => {
    const url = new URL(name, base + "/" + from)
    if (url.origin !== base) throw new Error("Expected local asset")

    return decodeURIComponent(url.pathname.slice(1))
  }

  const read = (file: string) => {
    const blob = files.get(file)
    if (!blob) throw new Error("Expected packaged file")

    return blob
  }

  const urls = new Map<string, string>()
  const asset = (name: string, from = entry) => {
    const file = path(name, from)
    let url = urls.get(file)
    if (url === undefined) {
      url = URL.createObjectURL(read(file))
      urls.set(file, url)
    }

    return url + (name.includes("#") ? name.slice(name.indexOf("#")) : "")
  }

  const scriptUrl = (text: string) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }))
  const imports: Record<string, string> = Object.create(null)
  if (options.size) imports["@envoyos/widget"] = scriptUrl("export const widget = window.widget; export default widget")
  else imports["@envoyos/wallpaper"] = scriptUrl("export const wallpaper = window.wallpaper; export default wallpaper")

  const script = (text: string, from: string) =>
    text
      .replace(
        /(\b(?:from\s*|import\s*(?:\(\s*)?))(["'])(\.{0,2}\/[^'"\n]+)\2/g,
        (_, prefix: string, _quote: string, name: string) => prefix + JSON.stringify("@files/" + path(name, from))
      )
      .replace(
        /\bnew\s+URL\(\s*(['"])([^'"\n]+)\1\s*,\s*import\.meta\.url\s*\)/g,
        (_, _quote: string, name: string) => "new URL(" + JSON.stringify(asset(name, from)) + ")"
      )

  const styles = new Map<string, string>()
  const linked = new Map<string, string | null>()

  const styleText = (name: string) => {
    const text = styles.get(name)
    if (text === undefined) throw new Error("Expected packaged stylesheet")

    return text
  }

  function stylesheet(name: string) {
    if (!linked.has(name)) {
      linked.set(name, null)
      const text = css(styleText(name), name)
      linked.set(name, URL.createObjectURL(new Blob([text], { type: "text/css" })))
    }
    const url = linked.get(name)
    if (!url) throw new Error("Circular stylesheet")

    return url
  }

  const css = (text: string, from: string): string =>
    text
      .replace(
        /@import\s+(?:url\(\s*)?["']?([^\s"'()]+)["']?\s*\)?/gi,
        (_, name: string) => "@import " + JSON.stringify(stylesheet(path(name, from))) + " "
      )
      .replace(
        /url\(\s*(["']?)([^"')]+?)\1\s*\)/gi,
        (match, _quote: string, name: string) =>
          /^(#|data:|blob:)/i.test(name) ? match : "url(" + JSON.stringify(asset(name, from)) + ")"
      )

  for (const [name, blob] of files) {
    if (/\.css$/i.test(name)) styles.set(name, await blob.text())
  }

  for (const [name, blob] of files) {
    if (/\.[cm]?js$/i.test(name)) imports["@files/" + name] = scriptUrl(script(await blob.text(), name))
  }

  const map = document.createElement("script")
  map.type = "importmap"
  map.textContent = JSON.stringify({ imports })
  document.head.append(map)

  function resolveImages(state: PlayerOptions) {
    for (const key of state.images || []) {
      if (state.settings[key]) state.settings[key] = asset("/" + String(state.settings[key]))
    }

    return state
  }

  const player = install(resolveImages(options), asset)
  const markup = new DOMParser().parseFromString(await read(entry).text(), "text/html")
  for (const tag of markup.querySelectorAll("base,meta,iframe,frame,object,embed,link:not([rel=stylesheet])")) {
    tag.remove()
  }
  for (const style of markup.querySelectorAll("style")) style.textContent = css(style.textContent ?? "", entry)
  for (const link of markup.querySelectorAll("link[rel=stylesheet]")) {
    const name = path(link.getAttribute("href") ?? "", entry)
    const style = markup.createElement("style")
    style.textContent = css(styleText(name), name)
    link.replaceWith(style)
  }
  for (const tag of markup.querySelectorAll("[style]")) {
    tag.setAttribute("style", css(tag.getAttribute("style") ?? "", entry))
  }
  for (const tag of markup.querySelectorAll("[src],[poster],image,use")) {
    if (tag.localName === "script") continue
    for (const key of ["src", "poster", "href", "xlink:href"]) {
      const value = tag.getAttribute(key)
      if (value && !/^(#|data:|blob:)/i.test(value)) tag.setAttribute(key, asset(value))
    }
  }

  const scripts = [...markup.querySelectorAll("script")].filter((tag) =>
    /^(module|(?:text|application)\/javascript)?$/i.test(tag.getAttribute("type") || "")
  )
  for (const tag of scripts) tag.remove()
  for (const attr of markup.documentElement.attributes) document.documentElement.setAttribute(attr.name, attr.value)
  document.head.append(...markup.head.childNodes)
  document.body.replaceWith(markup.body)

  for (const tag of scripts) {
    const node = document.createElement("script")
    const source = tag.getAttribute("src")
    node.type = tag.getAttribute("type") || "text/javascript"

    if (source) {
      const file = path(source, entry)
      node.src = imports["@files/" + file] || scriptUrl(script(await read(file).text(), file))
    } else if (node.type === "module") node.src = scriptUrl(script(tag.textContent ?? "", entry))
    else node.textContent = script(tag.textContent ?? "", entry)

    // A module script element instead of a dynamic import: compilers rewrite one into a helper call this
    // self-contained program cannot reach. Its load event fires once the module has evaluated.
    if (node.type === "module" || source) {
      await new Promise<void>((resolve, reject) => {
        node.onload = () => resolve()
        node.onerror = reject
        document.body.append(node)
      })
    } else document.body.append(node)
  }

  document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }))
  window.dispatchEvent(new Event("load"))
  player.sync()
  port.onmessage = (event) => player.update(resolveImages(event.data))
  port.postMessage("ready")
}
