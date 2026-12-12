import { assert, it } from "@effect/vitest"
import { applications } from "../../src/config/Applications.ts"

import { alpha, beta, domain } from "../fixtures/Applications.ts"

it("rejects conflicting ownership even if one app is disabled", () => {
  assert.throws(
    () => applications(domain, [alpha, { ...beta, host: alpha.host }], ["beta"]),
    /Duplicate or reserved host/
  )
  assert.throws(() => applications(domain, [{ ...alpha, host: "auth." + domain }]), /reserved host/)
  assert.throws(() => applications(domain, [{ ...alpha, host: "*." + domain }]), /Invalid application host/)
  assert.deepStrictEqual(applications(domain, [alpha, beta], ["beta"]), [alpha])
})
