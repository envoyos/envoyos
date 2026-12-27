import { assert } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import type { Principal } from "@envoyos/integrations/Authority"
import * as Clients from "@envoyos/mcp/Clients"
import type { McpRegistration } from "@envoyos/protocol/Mcp"
import { Effect, Schema } from "effect"

// What a case may leave out of a registration.
type Defaulted = "system" | "changes"

/** @internal */
export const oauthClient = Effect.fnUntraced(function*(url: string, audience: string, owner: Principal, app: string) {
  const base = new URL(url).origin
  const clientId = "envoyos-desktop"
  const redirect = "http://127.0.0.1:9123/callback"
  const post = (params: Record<string, string>) =>
    Effect.tryPromise(() =>
      fetch(base + "/oauth/token", {
        method: "POST",
        body: new URLSearchParams({ client_id: clientId, resource: audience, ...params })
      })
    )
  const tokens = Effect.fnUntraced(function*(response: Response) {
    assert.strictEqual(response.status, 200)
    return yield* Schema.decodeUnknownEffect(
      Schema.Struct({ access_token: Schema.String, refresh_token: Schema.String, expires_in: Schema.Int })
    )(yield* Effect.tryPromise(() => response.json()))
  })
  // A case that says nothing about EnvoyOS's own tools or the mode for changes gets none and must ask.
  const connect = Effect.fnUntraced(function*(
    input:
      & Omit<typeof McpRegistration.Type, "request" | Defaulted>
      & Partial<Pick<typeof McpRegistration.Type, Defaulted>>
  ) {
    const verifier = opaqueToken()
    const query = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirect,
      resource: audience,
      state: "owner",
      code_challenge: sha256Base64Url(verifier),
      code_challenge_method: "S256"
    })
    const invalid = new URLSearchParams(query)
    invalid.set("redirect_uri", "https://example.org/callback")
    assert.strictEqual(
      (yield* Effect.tryPromise(() => fetch(base + "/oauth/authorize?" + invalid, { redirect: "manual" }))).status,
      400
    )
    const response = yield* Effect.tryPromise(() => fetch(base + "/oauth/authorize?" + query, { redirect: "manual" }))
    assert.strictEqual(response.status, 303)
    const request = new URL(response.headers.get("location")!).searchParams.get("authorize")!
    const existing = new Set((yield* Clients.list(owner.owner)).map((c) => c.id))
    const result = yield* Clients.approve({ ...owner, apps: [...owner.apps, app] }, audience, {
      system: [],
      changes: "ask",
      ...input,
      request
    })
    const returned = new URL(result.redirect)
    assert.strictEqual(returned.searchParams.get("state"), "owner")
    const form = {
      grant_type: "authorization_code",
      redirect_uri: redirect,
      code: returned.searchParams.get("code")!,
      code_verifier: verifier
    }
    assert.strictEqual((yield* post({ ...form, code_verifier: opaqueToken() })).status, 400)
    assert.strictEqual((yield* post({ ...form, resource: base })).status, 400)
    const pair = yield* tokens(yield* post(form))
    assert.strictEqual(pair.expires_in, 900)
    const client = (yield* Clients.list(owner.owner)).find((c) => !existing.has(c.id))!
    return { client, form, token: pair.access_token, refresh: pair.refresh_token }
  })
  const challenge = yield* Effect.tryPromise(() => fetch(url))
  assert.strictEqual(challenge.status, 401)
  assert.include(challenge.headers.get("www-authenticate") ?? "", "oauth-protected-resource/mcp")
  assert.strictEqual(
    (yield* Effect.tryPromise(() => fetch(base + "/.well-known/oauth-authorization-server"))).status,
    200
  )
  return { connect, post, tokens }
})
