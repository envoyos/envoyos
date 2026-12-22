/**
 * Tests the account form schemas and the messages they show.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import { ChangeForm } from "../../src/features/account/model/changeForm.ts"
import { PairingForm } from "../../src/features/account/model/pairingForm.ts"
import { RecoverForm } from "../../src/features/account/model/recoverForm.ts"
import { setupForm } from "../../src/features/account/model/setupForm.ts"

// The fields a form marks invalid, as TanStack Form reads them from the Standard Schema issues.
function invalidFields(schema: Schema.Top, value: unknown) {
  const result = Schema.toStandardSchemaV1(schema as Schema.Codec<unknown>)["~standard"].validate(value)
  if (result instanceof Promise) throw new Error("Account forms validate synchronously")

  return (result.issues ?? []).map((issue) =>
    issue.path?.map((segment) => typeof segment === "object" ? segment.key : segment).join(".")
  )
}

const code = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFG"
const credentials = { username: "casey", password: "correct horse battery", repeat: "correct horse battery" }

describe("account forms", () => {
  it.each(
    [
      ["a 7-character password", ChangeForm, { ...credentials, password: "1234567", repeat: "1234567" }, ["password"]],
      ["a repeat that differs", ChangeForm, { ...credentials, repeat: "correct horse battery!" }, ["repeat"]],
      ["a recovery code of the wrong length", RecoverForm, { ...credentials, code: code.slice(1) }, ["code"]],
      ["a pairing code with a short group", PairingForm, { code: "1A2B-3C4D-5E6F-7A8" }, ["code"]],
      [
        "an empty setup",
        setupForm(true),
        { workspaceName: " ", displayName: "", secret: "", username: "", password: "", repeat: "" },
        ["workspaceName", "secret", "username", "password"]
      ]
    ] as const
  )("rejects %s on its field", (_, schema, value, fields) => {
    assert.deepStrictEqual(invalidFields(schema, value), [...fields])
  })

  it.each(
    [
      ["new credentials", ChangeForm, credentials],
      ["recovery with a whole code", RecoverForm, { ...credentials, code: " " + code + " " }],
      ["a lowercase pairing code", PairingForm, { code: "1a2b-3c4d-5e6f-7a8b" }],
      [
        "setup from a link, which needs no secret",
        setupForm(false),
        { workspaceName: "Studio", displayName: "", secret: "", ...credentials }
      ]
    ] as const
  )("accepts %s", (_, schema, value) => {
    assert.deepStrictEqual(invalidFields(schema, value), [])
  })
})
