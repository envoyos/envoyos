/**
 * Browser runner shared by Home and the local wallpaper preview.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Content-Security-Policy for the frame document and the player inside it. Package code may run inline
 * and from blob URLs, and may reach nothing outside the frame. The edge adds `frame-ancestors`.
 *
 * @stability unstable
 * @category Wallpaper
 * @since 0.0.1
 */
export const framePolicy: string = [
  "default-src 'none'",
  "script-src 'unsafe-inline' blob:",
  "frame-src 'none'",
  "worker-src 'none'",
  "connect-src blob: data:",
  "img-src blob: data:",
  "font-src blob: data:",
  "media-src blob: data:",
  "style-src 'unsafe-inline' blob:",
  "base-uri 'none'",
  "form-action 'none'"
].join("; ")

const shell = `<!doctype html><html><head>
<meta http-equiv="Content-Security-Policy" content="${framePolicy}">
<meta name="referrer" content="no-referrer">
<meta http-equiv="x-dns-prefetch-control" content="off">
<style>html,body{height:100%;width:100%;margin:0;overflow:hidden;background:transparent}</style>
</head><body>`

const lifecycle = String.raw`
function installPlayer(options, asset) {
  const listeners = new EventTarget()

  const subscribe = (type) => (fn) => {
    const notify = (event) => fn(event.detail)
    listeners.addEventListener(type, notify)

    return () => listeners.removeEventListener(type, notify)
  }

  const emit = (type, detail) => listeners.dispatchEvent(new CustomEvent(type, { detail }))

  const wallpaper = Object.freeze({
    get settings() {
      return options.settings
    },
    get theme() {
      return options.dark ? "dark" : "light"
    },
    get paused() {
      return options.paused
    },
    get speed() {
      return options.speed
    },
    get size() {
      return options.size
    },
    onResize: subscribe("resize"),
    get fps() {
      return options.fps
    },
    onSettingsChange: subscribe("settings"),
    onThemeChange: subscribe("theme"),
    onPause: subscribe("pause"),
    onResume: subscribe("resume"),
    asset
  })
  Object.defineProperty(window, options.size ? "widget" : "wallpaper", { value: wallpaper })
  Object.freeze(options.settings)

  const request = window.requestAnimationFrame.bind(window)
  const cancel = window.cancelAnimationFrame.bind(window)
  const callbacks = new Map()
  const animations = new Map()
  const suspended = new WeakSet()
  let token = 0, frame = 0, elapsed = 0, last = 0, next = 0
  let roots = []

  function schedule() {
    if (!frame && !options.paused && (callbacks.size || roots.length || animations.size)) frame = request(tick)
  }

  function tick(now) {
    frame = 0
    if (options.paused) return

    if (now >= next - 1) {
      const interval = 1000 / Math.max(1, Math.min(60, options.fps))
      next = !next || now > next + interval ? now + interval : next + interval
      if (last) elapsed += (now - last) * options.speed / 100
      last = now
      for (const root of roots) root.setCurrentTime(elapsed / 1000)
      for (const [animation, start] of animations) {
        if (animation.playState === "idle" || !animation.effect) {
          animations.delete(animation)
        } else if (elapsed - start >= animation.effect.getComputedTiming().endTime) {
          animation.finish()
          animations.delete(animation)
        } else animation.currentTime = elapsed - start
      }

      for (const id of [...callbacks.keys()]) {
        const callback = callbacks.get(id)
        callbacks.delete(id)
        if (callback) callback(elapsed)
      }
    }
    schedule()
  }

  window.requestAnimationFrame = (callback) => {
    callbacks.set(++token, callback)
    schedule()

    return token
  }

  window.cancelAnimationFrame = (id) => callbacks.delete(id)

  function syncMedia(media) {
    media.muted = true
    media.playbackRate = options.speed / 100

    if (options.paused && !media.paused) {
      suspended.add(media)
      media.pause()
    } else if (!options.paused && suspended.delete(media)) {
      media.play().catch((error) => {
        if (!options.paused && media.isConnected) throw error
      })
    }
  }

  document.addEventListener("play", (event) => syncMedia(event.target), true)

  function sync() {
    for (const media of document.querySelectorAll("video,audio")) syncMedia(media)

    roots = [...document.querySelectorAll("svg")].filter((svg) =>
      svg.querySelector("animate,animateTransform,animateMotion,set")
    )
    for (const root of roots) root.pauseAnimations()
    for (const animation of document.getAnimations()) {
      if (animation.playState !== "running" || animations.has(animation)) continue
      animations.set(animation, elapsed - (animation.currentTime || 0))
      animation.pause()
    }
    schedule()
  }

  document.addEventListener("animationstart", sync)
  document.addEventListener("transitionstart", sync)

  return {
    sync,
    update(nextOptions) {
      const previous = options
      options = nextOptions
      Object.freeze(options.settings)

      if (previous.paused !== options.paused) {
        cancel(frame)
        frame = last = next = 0
        emit(options.paused ? "pause" : "resume")
      }
      if (previous.size !== options.size) emit("resize", options.size)
      if (previous.dark !== options.dark) emit("theme", wallpaper.theme)

      const names = Object.keys(options.settings)
      if (
        previous.speed !== options.speed || previous.fps !== options.fps ||
        names.length !== Object.keys(previous.settings).length ||
        names.some((name) => previous.settings[name] !== options.settings[name])
      ) {
        emit("settings", options.settings)
      }

      sync()
    }
  }
}
`

const loader = String.raw`
async function mount({ files, entry, options }, port) {
  const base = "https://wallpaper.invalid"
  const path = (name, from) => {
    const url = new URL(name, base + "/" + from)
    if (url.origin !== base) throw new Error("Expected local asset")

    return decodeURIComponent(url.pathname.slice(1))
  }

  const urls = new Map()
  const asset = (name, from = entry) => {
    const file = path(name, from)
    if (!urls.has(file)) urls.set(file, URL.createObjectURL(files.get(file)))

    return urls.get(file) + (name.includes("#") ? name.slice(name.indexOf("#")) : "")
  }

  const scriptUrl = (text) => URL.createObjectURL(new Blob([text], { type: "text/javascript" }))
  const imports = Object.create(null)
  if (options.size) imports["@envoyos/widget"] = scriptUrl("export const widget = window.widget; export default widget")
  else imports["@envoyos/wallpaper"] = scriptUrl("export const wallpaper = window.wallpaper; export default wallpaper")

  const script = (text, from) =>
    text
      .replace(
        /(\b(?:from\s*|import\s*(?:\(\s*)?))(["'])(\.{0,2}\/[^'"\n]+)\2/g,
        (_, prefix, quote, name) => prefix + JSON.stringify("@files/" + path(name, from))
      )
      .replace(
        /\bnew\s+URL\(\s*(['"])([^'"\n]+)\1\s*,\s*import\.meta\.url\s*\)/g,
        (_, quote, name) => "new URL(" + JSON.stringify(asset(name, from)) + ")"
      )

  const styles = new Map()
  const linked = new Map()

  function stylesheet(name) {
    if (!linked.has(name)) {
      linked.set(name, null)
      const text = css(styles.get(name), name)
      linked.set(name, URL.createObjectURL(new Blob([text], { type: "text/css" })))
    }
    const url = linked.get(name)
    if (!url) throw new Error("Circular stylesheet")

    return url
  }

  const css = (text, from) =>
    text
      .replace(
        /@import\s+(?:url\(\s*)?["']?([^\s"'()]+)["']?\s*\)?/gi,
        (_, name) => "@import " + JSON.stringify(stylesheet(path(name, from))) + " "
      )
      .replace(
        /url\(\s*(["']?)([^"')]+?)\1\s*\)/gi,
        (match, quote, name) =>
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

  function resolveImages(state) {
    for (const key of state.images || []) {
      if (state.settings[key]) state.settings[key] = asset("/" + state.settings[key])
    }

    return state
  }

  const player = installPlayer(resolveImages(options), asset)
  const markup = new DOMParser().parseFromString(await files.get(entry).text(), "text/html")
  for (const tag of markup.querySelectorAll("base,meta,iframe,frame,object,embed,link:not([rel=stylesheet])")) {
    tag.remove()
  }
  for (const style of markup.querySelectorAll("style")) style.textContent = css(style.textContent, entry)
  for (const link of markup.querySelectorAll("link[rel=stylesheet]")) {
    const name = path(link.getAttribute("href"), entry)
    const style = markup.createElement("style")
    style.textContent = css(styles.get(name), name)
    link.replaceWith(style)
  }
  for (const tag of markup.querySelectorAll("[style]")) tag.setAttribute("style", css(tag.getAttribute("style"), entry))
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
      node.src = imports["@files/" + file] || scriptUrl(script(await files.get(file).text(), file))
    } else if (node.type === "module") node.src = scriptUrl(script(tag.textContent, entry))
    else node.textContent = script(tag.textContent, entry)

    if (node.type === "module") await import(node.src)
    else if (source) {
      await new Promise((resolve, reject) => {
        node.onload = resolve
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
`

const player = `${shell}<script>
(() => {
  ${lifecycle}
  ${loader}
  function receive(event) {
    if (event.source !== parent || self.origin !== "null" || !event.ports[0]) return
    window.removeEventListener("message", receive)

    const port = event.ports[0]
    const fail = () => port.postMessage("error")
    window.addEventListener("error", fail, true)
    window.addEventListener("unhandledrejection", fail)
    const seal = (target, key) =>
      Object.defineProperty(target, key, { value: undefined, configurable: false, writable: false })
    for (const key of ["RTCPeerConnection", "webkitRTCPeerConnection", "RTCDataChannel"]) seal(window, key)

    // The frame policy stops URL frames and workers, but a srcdoc frame needs no request and would hand package
    // code a fresh realm with the constructors above. Remove nested frames before they load, in shadow trees too,
    // and remove the parsers that build shadow trees without attachShadow.
    const roots = [document]
    const nested = "iframe,frame,object,embed,fencedframe"
    const guard = new MutationObserver(() => {
      for (const root of roots) for (const tag of root.querySelectorAll(nested)) tag.remove()
    })
    const attach = Element.prototype.attachShadow
    Object.defineProperty(Element.prototype, "attachShadow", {
      configurable: false,
      writable: false,
      value(init) {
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

    mount(event.data, port).catch(fail)
  }
  window.addEventListener("message", receive)
})()
</script></body></html>`

// A sandboxed document can navigate itself. Its parent's frame-src blocks that request, and the second load
// reports "navigated" so Home can turn the package off. Keep the parent free of package code and never
// interpolate any package bytes into srcdoc.
function frameDocument(interactive: boolean) {
  return `${shell}<script>
function receive(event) {
  if (event.source !== parent || self.origin !== "null" || !event.ports[0]) return
  window.removeEventListener("message", receive)

  const frame = document.createElement("iframe")
  frame.sandbox = "allow-scripts"
  ${interactive ? "frame.title = \"Widget content\"" : "frame.tabIndex = -1; frame.inert = true"}
  frame.referrerPolicy = "no-referrer"
  frame.style.cssText = "display:block;width:100%;height:100%;border:0;pointer-events:${interactive ? "auto" : "none"}"

  const port = event.ports[0]
  const channel = new MessageChannel()
  channel.port1.onmessage = ({ data }) => {
    if (data === "ready" || data === "error") port.postMessage(data)
  }
  port.onmessage = ({ data }) => channel.port1.postMessage(data)
  frame.onload = () => {
    frame.onload = () => port.postMessage("navigated")
    frame.contentWindow.postMessage(event.data, "*", [channel.port2])
  }
  frame.srcdoc = ${JSON.stringify(player).replaceAll("</", "<\\/")}
  document.body.append(frame)
}
window.addEventListener("message", receive)
</script></body></html>`
}

/**
 * Frame document for installed widgets. Serve it by URL with framePolicy and load it in an iframe sandboxed
 * with allow-scripts alone. Pass a MessagePort and the same payload as wallpaperFrame, including the widget size
 * in options.
 * @stability unstable
 * @category Widgets
 * @since 0.0.1
 */
export const widgetFrame: string = frameDocument(true)

/**
 * Frame document for web wallpapers. Serve it by URL with framePolicy, because a srcdoc frame would inherit the
 * parent's policy. Load it in an inert iframe sandboxed with allow-scripts alone. Pass a MessagePort and
 * {files, entry, options} after load. The port accepts options and reports ready or error.
 *
 * @stability unstable
 * @category Wallpaper
 * @since 0.0.1
 */
export const wallpaperFrame: string = frameDocument(false)
