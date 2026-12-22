import { assert, describe, it } from "@effect/vitest"

import { oauthEndpoint } from "../src/OpenApiOAuth.ts"

describe("oauthEndpoint", () => {
  it.each([
    ["https://auth.example.com/oauth/token", "https://auth.example.com/oauth/token"],
    ["https://auth.example.com", "https://auth.example.com/"],
    ["https://auth.example.com/authorize?audience=api", "https://auth.example.com/authorize?audience=api"]
  ])("accepts %s", (url, href) => {
    assert.strictEqual(oauthEndpoint(url)?.href, href)
  })

  it.each([
    "http://auth.example.com/token",
    "https://auth.example.com:8443/token",
    "https://client:secret@auth.example.com/token",
    "https://auth.example.com/token#fragment",
    "https://10.0.0.1/token",
    "https://[::1]/token",
    "https://localhost/token",
    "https://AUTH.example.com/token",
    "https://auth.example.com/authorize?scope=admin",
    "https://auth.example.com/authorize?redirect_uri=https://evil.example",
    "https://auth.example.com/token?client_secret=leaked",
    "https://auth.example.com/authorize?resource=https://evil.example"
  ])("rejects %s", (url) => {
    assert.isUndefined(oauthEndpoint(url))
  })

  it("rejects a value that is not a string", () => {
    assert.isUndefined(oauthEndpoint(new URL("https://auth.example.com/token")))
  })
})
