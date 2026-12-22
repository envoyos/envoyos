/** The failure tags and messages screens show. */
import { assert, it } from "@effect/vitest"
import { Conflict, FreshSignInRequired, Invalid } from "@envoyos/sdk/Errors"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"

import { failureDetail, failureMessage, failureTag } from "../src/lib/failureMessage.ts"

it("names typed API failures and leaves defects and foreign errors to the caller", () => {
  const cases = [
    [Cause.fail(new Conflict({})), "Conflict"],
    [Cause.fail(new FreshSignInRequired({})), "FreshSignInRequired"],
    [Cause.fail({ _tag: "ParseError" }), undefined],
    [Cause.die(new Error("socket closed")), undefined]
  ] as const

  assert.deepStrictEqual(
    cases.map(([cause]) => failureTag(AsyncResult.failure(cause))),
    cases.map(([, tag]) => tag)
  )
  assert.strictEqual(
    failureMessage(AsyncResult.failure(Cause.fail(new Conflict({})))),
    "This changed since you opened it. Reload to see the latest version, then try again."
  )
  assert.strictEqual(failureMessage(AsyncResult.success(1)), undefined)
})

it("reads the provider detail a typed failure carries", () => {
  const detail = "model_not_found: The model does not exist."

  assert.strictEqual(failureDetail(AsyncResult.failure(Cause.fail(new Invalid({ detail })))), detail)
  assert.strictEqual(failureDetail(AsyncResult.failure(Cause.fail(new Conflict({})))), undefined)
})
