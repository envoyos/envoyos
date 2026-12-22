/**
 * The HTTPS origins the browser specs open, on the local edge or the apps' Vite dev servers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { environment } from "./Environment.ts"

const edge = (label: string) => "https://" + (label ? label + "." : "") + "os.localhost:" + environment.port

/**
 * Each site the edge serves: Home and the sign-in pages at the bare host, the fixture apps, the linked fixture apps,
 * Core, Console, Share, object storage and the UI kit catalog.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const origins = {
  home: edge(""),
  alpha: edge("alpha"),
  beta: edge("beta"),
  linkedAlpha: edge("linked-alpha"),
  linkedBeta: edge("linked-beta"),
  api: edge("api"),
  console: edge("console"),
  share: edge("share"),
  storage: edge("storage"),
  kit: edge("ui")
}

/**
 * Where preview specs open each app. With `TEST_PREVIEW_DEV` they use the Vite dev servers (`pnpm preview:console`,
 * `preview:home`, `preview:share`), which serve the same preview without the edge, its CSP or a rebuild.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const previewOrigins = environment.previewDev
  ? { console: "http://localhost:4004", home: "http://localhost:4001", share: "http://localhost:4003" }
  : { console: origins.console, home: origins.home, share: origins.share }
