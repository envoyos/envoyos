import { assert, describe, it } from "@effect/vitest"
import { installHook } from "../../../src/page/Hook.ts"
import { openRelay } from "../../utils/Relay.ts"
import { serveX } from "../../utils/XServer.ts"

serveX(window)
installHook(window)

describe("installHook", () => {
  it("responses before the relay's channel opens: held, then handed over", async () => {
    await (await fetch("https://x.com/i/api/graphql/abc/TweetDetail")).text()

    const relay = openRelay(window)
    const record = await relay.next("response")

    assert.strictEqual(record.operation, "TweetDetail")
  })
})
