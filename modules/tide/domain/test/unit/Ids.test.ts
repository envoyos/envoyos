import { assert, describe, it } from "@effect/vitest"
import { AccountId, PersonId, RequestId, typeId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import * as Schema from "effect/Schema"

describe("typeId", () => {
  it.each([
    ["account_01m9d3xr80f8dr5gymwqvafe69", true],
    ["account_01m9d7bkw0e00800000000007z", true],
    ["person_01m9d3xr80f8dr5gymwqvafe69", false],
    ["account_", false],
    ["Account_01m9d3xr80f8dr5gymwqvafe69", false],
    // The first character can carry only 3 bits: 8 and above overflow 128 bits.
    ["account_81m9d3xr80f8dr5gymwqvafe69", false],
    // Version 0 in the 11th character: not a UUID tide makes.
    ["account_01m9d3xr800f8dr5gymwqvafe6", false],
    // `u` is not in Crockford's base32.
    ["account_01m9d3xr80f8dr5gymwqvafeu9", false]
  ])("%s is an account id: %s", (input, expected) => {
    assert.strictEqual(Schema.is(typeId("account"))(input), expected)
  })
})

describe("AccountId", () => {
  it("decodes and encodes back to the same string", () => {
    const id = Schema.decodeUnknownSync(AccountId)("account_01m9d3xr80f8dr5gymwqvafe69")

    assert.strictEqual(Schema.encodeSync(AccountId)(id), "account_01m9d3xr80f8dr5gymwqvafe69")
  })

  it("refuses another entity's id", () => {
    assert.isFalse(Schema.is(AccountId)("person_01m9d3xr80f8dr5gymwqvafe69"))
    assert.isTrue(Schema.is(PersonId)("person_01m9d3xr80f8dr5gymwqvafe69"))
  })

  it("sorts by creation time as a string", () => {
    const earlier = "account_01m9d3xr80f8dr5gymwqvafe69" // 2026-12-09T10:00Z
    const later = "account_01m9d7bkw0e00800000000007z" // 2026-12-09T11:00Z

    assert.deepStrictEqual([later, earlier].sort(), [earlier, later])
  })
})

describe("UserId", () => {
  it("is a user_ TypeID, never an account's", () => {
    assert.isTrue(Schema.is(UserId)("user_01m9d3xr80f8dr5gymwqvafe69"))
    assert.isFalse(Schema.is(UserId)("account_01m9d3xr80f8dr5gymwqvafe69"))
  })
})

describe("XPostId", () => {
  it.each([
    ["1866123456789012345", true],
    ["0", true],
    ["", false],
    ["18661234567890123456789", false],
    ["post_1866", false]
  ])("%s is a post id on X: %s", (input, expected) => {
    assert.strictEqual(Schema.is(XPostId)(input), expected)
  })
})

describe("RequestId", () => {
  it("accepts a UUID and refuses anything else", () => {
    assert.isTrue(Schema.is(RequestId)("01a25a3e-e100-7a1b-82c3-d4e5f6a7b8c9"))
    assert.isFalse(Schema.is(RequestId)("not-a-uuid"))
  })
})
