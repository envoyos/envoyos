/**
 * Tests the browser-safe notification contracts: the channel kinds apps read, the push endpoints Core accepts.
 */
import { assert, it } from "@effect/vitest"
import * as Sdk from "@envoyos/sdk/Notifications"
import { Schema } from "effect"

import { ChannelKind, PushDestination, PushMessage } from "../src/Notifications.ts"

const destination = (endpoint: string) => ({
  kind: "push",
  device: "phone",
  endpoint,
  keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) }
})

it("declares the channel kinds apps decode in their preferences", () => {
  assert.deepStrictEqual(ChannelKind.literals, Sdk.ChannelKind.literals)
})

it.each([
  "https://fcm.googleapis.com/fcm/send/device-1",
  "https://updates.push.services.mozilla.com/wpush/v2/gAAAA",
  "https://web.push.apple.com/QGx2bS1kZXZpY2U",
  // Edge on Windows subscribes through WNS, with the channel token in the query.
  "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAB%2bXq%2fTtV0&sig=abc"
])("accepts the push service endpoint %s", (endpoint) => {
  assert.isTrue(Schema.is(PushDestination)(destination(endpoint)))
})

it.each([
  "https://push.example.com/send/device-1",
  "https://notify.windows.com.example.com/w/?token=a",
  "http://fcm.googleapis.com/fcm/send/device-1",
  "https://fcm.googleapis.com/fcm/send/device#fragment"
])("refuses the endpoint %s, which no browser push service issues", (endpoint) => {
  assert.isFalse(Schema.is(PushDestination)(destination(endpoint)))
})

it("decodes the version 1 push payload a Home worker receives", () => {
  const payload = JSON.stringify({
    v: 1,
    title: "Approval requested",
    text: "You have a new notification.",
    link: "https://home.example.test/",
    urgency: "urgent",
    later: "a field a later version adds"
  })

  assert.deepStrictEqual(Schema.decodeUnknownSync(Schema.fromJsonString(PushMessage))(payload), {
    v: 1,
    title: "Approval requested",
    text: "You have a new notification.",
    link: "https://home.example.test/",
    urgency: "urgent"
  })
})
