/**
 * Tests that Core's channel kinds and the kinds apps read in their preferences stay the same list.
 */
import { assert, it } from "@effect/vitest"
import * as Sdk from "@envoyos/sdk/Notifications"

import { ChannelKind } from "../src/Notifications.ts"

it("declares the channel kinds apps decode in their preferences", () => {
  assert.deepStrictEqual(ChannelKind.literals, Sdk.ChannelKind.literals)
})
