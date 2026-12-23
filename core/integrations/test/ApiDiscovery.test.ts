/**
 * The redirect URI registered with imported API issuers stays fixed across releases.
 */
import { assert, it } from "@effect/vitest"

import { clientDocument, issuerCallback } from "../src/providers/ApiDiscovery.ts"

it("derives the frozen redirect URI and client ID of an imported API issuer", () => {
  const callback = issuerCallback("https://api.envoyos.test", {
    origin: "https://api.example.com",
    issuer: "https://auth.example.com",
    authorization: "https://auth.example.com/authorize",
    token: "https://auth.example.com/token",
    revocation: "",
    registration: "",
    resource: "https://api.example.com"
  })

  assert.strictEqual(
    callback,
    "https://api.envoyos.test/integrations/openapi/QC_iFmX7_sIrRKWkme32dvc9_JhcdlkKhJFJXub_IA8/callback"
  )
  assert.strictEqual(
    clientDocument(callback).client_id,
    "https://api.envoyos.test/integrations/openapi/QC_iFmX7_sIrRKWkme32dvc9_JhcdlkKhJFJXub_IA8/client.json"
  )
})
