/**
 * Browser runner shared by Home and the local wallpaper preview.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { frame } from "./inline/Frame.ts"
import { installPlayer } from "./inline/Lifecycle.ts"
import { mount } from "./inline/Loader.ts"
import { player as playerProgram } from "./inline/Player.ts"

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

// Each program is a self-contained function, so its source text runs on its own in the frame.
const playerScript = "(" + String(playerProgram) + ")(" + String(mount) + ", " + String(installPlayer) + ")"
const player = `${shell}<script>${playerScript}</script></body></html>`

// Escaping `</` keeps the serialized player from closing the frame's script element.
const frameDocument = (interactive: boolean) => {
  const options = JSON.stringify({ interactive, player }).replaceAll("</", "<\\/")

  return `${shell}<script>(${String(frame)})(${options})</script></body></html>`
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
