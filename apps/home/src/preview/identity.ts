/**
 * An in-memory identity server for the account preview. It answers the identity atoms with fixed sample records,
 * so preview forms validate and submit like live ones and no request leaves the page.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

import type { Credentials } from "../features/account/atoms/passkeys.ts"

const owner = { id: "00000000-0000-4000-8000-000000000001", kind: "owner" } as const
const guest = { id: "00000000-0000-4000-8000-000000000002", kind: "guest" } as const

/**
 * Sample recovery codes in the live format.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const previewCodes = Array.from({ length: 8 }, (_, index) => `preview${index + 1}`.padEnd(43, "x"))

/**
 * A sample pairing request.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const previewPairing = {
  label: "Studio laptop",
  kind: "terminal",
  app: "system",
  actions: ["inspect"],
  resource: null,
  pairUntil: Date.UTC(2026, 11, 12, 12, 30)
}

const decoder = new TextDecoder()

function answer(path: string, body: Record<string, unknown>, mode: { current: unknown }) {
  switch (path) {
    case "/identity/password":
      return body.mode === "login" || body.mode === "change" ? owner : { ...owner, codes: previewCodes }
    case "/identity/begin":
      mode.current = body.mode
      return { challenge: "preview", options: {} }
    case "/identity/finish":
      if (mode.current === "guest") return guest
      return mode.current === "recover" ? { ...owner, codes: previewCodes } : owner
    case "/identity/verify-invite":
      return body.code ? { verified: true, invitation: "preview-invitation" } : { delivery: "accepted" }
    case "/identity/claim":
      return { id: guest.id }
    case "/identity/logout":
      return { ok: true }
    case "/identity/codes":
      return { codes: previewCodes }
    default:
      return previewPairing
  }
}

/**
 * The preview's identity transport. Each answer is JSON with status 200, decoded by the same endpoint schemas as
 * live responses.
 *
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const previewTransport = Layer.sync(HttpClient.HttpClient, () => {
  const mode = { current: undefined as unknown }

  return HttpClient.make((request, url) =>
    Effect.sync(() => {
      const body = request.body._tag === "Uint8Array" ? JSON.parse(decoder.decode(request.body.body)) : {}

      return HttpClientResponse.fromWeb(
        request,
        Response.json(answer(url.pathname, body, mode))
      )
    })
  )
})

/**
 * A passkey prompt that always succeeds with a placeholder credential, which the preview transport accepts.
 *
 * @stability unstable
 * @category transport
 * @since 0.0.1
 */
export const previewCredentials: Credentials = {
  create: () => Effect.succeed({ preview: true }),
  get: () => Effect.succeed({ preview: true })
}
