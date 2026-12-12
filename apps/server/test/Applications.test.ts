import { assert, it } from "@effect/vitest"
import { fixtureApplications } from "@envoyos/protocol/Application"
import { applications } from "../src/Applications.ts"

const domain = "envoyos.localhost"
const [alpha, beta] = fixtureApplications(domain)
it("rejects conflicting ownership even if one app is disabled", () => {
  assert.throws(
    () => applications(domain, [alpha, { ...beta, host: alpha.host }], ["beta"]),
    /Duplicate or reserved host/
  )
  assert.throws(() => applications(domain, [{ ...alpha, host: "auth." + domain }]), /reserved host/)
  assert.throws(() => applications(domain, [{ ...alpha, host: "*." + domain }]), /Invalid application host/)
  assert.deepStrictEqual(applications(domain, [alpha, beta], ["beta"]), [alpha])
})
