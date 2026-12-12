import { assert, it } from "@effect/vitest"
import { alpha, beta, domain } from "../fixtures/Applications.ts"
import { http } from "../setup/Http.ts"

it("allows each browser origin only on its own prefix and proxies only opted-in hosts", async () => {
  const { send, close } = await http()
  const api = "api." + domain
  const origin = "https://" + alpha.host
  try {
    assert.deepStrictEqual(await send(api, origin, "/alpha/example", "OPTIONS"), { status: 204, allow: origin })
    assert.deepStrictEqual(await send(api, origin, "/beta/example"), { status: 403, allow: undefined })
    assert.strictEqual((await send(alpha.host, origin, "/alpha/example")).status, 403)
    assert.strictEqual((await send(beta.host, "https://" + beta.host, "/beta/example")).status, 200)
    assert.strictEqual((await send("other." + domain, origin, "/alpha/example")).status, 403)
  } finally {
    close()
  }
})

it("admits a payload at the byte limit and rejects the next byte", async () => {
  const { send, close } = await http()
  const api = "api." + domain
  const origin = "https://" + alpha.host
  try {
    const limit = "x".repeat(65536)
    assert.strictEqual((await send(api, origin, "/alpha/example", "POST", limit)).status, 200)
    assert.strictEqual((await send(api, origin, "/alpha/example", "POST", limit + "x")).status, 413)
  } finally {
    close()
  }
})
