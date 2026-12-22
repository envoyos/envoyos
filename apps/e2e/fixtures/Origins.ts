import { environment } from "./Environment.ts"

export const origins = {
  alpha: "https://alpha.os.localhost:" + environment.port,
  beta: "https://beta.os.localhost:" + environment.port,
  api: "https://api.os.localhost:" + environment.port
}

const edge = (label: string) => "https://" + (label ? label + "." : "") + "os.localhost:" + environment.port

/**
 * Where preview specs open each app. With `TEST_PREVIEW_DEV` they use the Vite dev servers (`pnpm preview:console`,
 * `preview:home`, `preview:share`), which serve the same preview without the edge, its CSP or a rebuild.
 */
export const previewOrigins = environment.previewDev
  ? { console: "http://localhost:4004", home: "http://localhost:4001", share: "http://localhost:4003" }
  : { console: edge("console"), home: edge(""), share: edge("share") }
