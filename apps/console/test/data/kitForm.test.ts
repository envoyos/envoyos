/** The recovery kit form's passphrase rules. */
import { assert, it } from "@effect/vitest"
import { kitLimit } from "@envoyos/protocol/RecoveryKit"
import { Schema } from "effect"

import { KitCreateForm, KitVerifyForm } from "../../src/features/data/model/kitForm.ts"

const paths = (schema: typeof KitCreateForm | typeof KitVerifyForm, input: unknown) => {
  const result = Schema.toStandardSchemaV1(schema)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => issue.path?.join("."))
}

it("rejects a 15-character passphrase on the passphrase field", () => {
  const short = "fifteen-chars-x"

  assert.deepStrictEqual(paths(KitCreateForm, { passphrase: short, repeat: short }), ["passphrase"])
})

it("rejects a repeat that differs from the passphrase on the repeat field", () => {
  assert.deepStrictEqual(
    paths(KitCreateForm, { passphrase: "a long recovery passphrase", repeat: "a long recovery passphrasf" }),
    ["repeat"]
  )
})

it("rejects a saved kit larger than the kit limit on the file field", () => {
  const file = new File([new Uint8Array(kitLimit + 1)], "workspace.envoyos")

  assert.deepStrictEqual(paths(KitVerifyForm, { file, passphrase: "secret", saved: true }), ["file"])
})
