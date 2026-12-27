/** The names of the owner's signed-in browsers. */
import { assert, it } from "@effect/vitest"
import { browserName } from "@envoyos/identity/SessionActivity"

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) "
const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) "

it.each([
  [mac + "Chrome/143.0.0.0 Safari/537.36", "Chrome on Mac"],
  [mac + "Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0", "Edge on Mac"],
  [mac + "Version/19.0 Safari/605.1.15", "Safari on Mac"],
  [iphone + "CriOS/143.0.0.0 Mobile/15E148 Safari/604.1", "Chrome on iPhone"],
  [
    "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36",
    "Chrome on Android"
  ],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0", "Firefox on Linux"],
  ["curl/8.9.1", null]
])("names the browser and device in %s", (agent, name) => {
  assert.strictEqual(browserName(agent), name)
})
