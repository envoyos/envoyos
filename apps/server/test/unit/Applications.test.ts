import { assert, it } from "@effect/vitest"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { releaseAction } from "@envoyos/protocol/Installation"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import { documentFor, manifestFor } from "@envoyos/protocol/Metadata"
import { Branding } from "@envoyos/sdk/Branding"
import { ConfigProvider, Effect, Schema } from "effect"
import { HttpServerRequest } from "effect/http"

import { applications } from "../../src/config/Applications.ts"
import { acceptsBody } from "../../src/platform/http/Body.ts"

import { alpha, beta, domain } from "../fixtures/Applications.ts"

it("rejects conflicting ownership even if one app is disabled", () => {
  assert.throws(
    () => applications(domain, [alpha, { ...beta, host: alpha.host }], ["beta"]),
    /Duplicate or reserved host/
  )
  assert.throws(() => applications(domain, [{ ...alpha, host: "auth." + domain }]), /reserved host/)
  assert.throws(() => applications(domain, [{ ...alpha, host: "*." + domain }]), /Invalid application host/)
  for (const id of ["home", "os", "alpha-"]) {
    assert.throws(() => applications(domain, [{ ...alpha, id }]))
    assert.throws(() => resolveBranding({ HOME_DEFAULT_APP: id }))
  }

  assert.throws(() => applications(domain, [{ ...alpha, modelRoles: ["_draft"] }]))
  assert.deepStrictEqual(applications(domain, [alpha, beta], ["beta"]), [alpha])
})

it("keeps public documents and manifests scoped to enabled applications", () => {
  assert.isFalse(Schema.is(releaseAction)({ action: "enable", app: "studio" }))
  const values = {
    OS_DOMAIN: "example.org",
    STUDIO_NAME: "Social",
    HOME_DEFAULT_APP: "studio",
    STUDIO_AUDIT_IP_SALT: "private-value"
  }
  const installation = resolveBranding(
    { ...values, AUTH_SEO_TITLE: "</script>Sign in", OS_ICON: "/branding/logo.png" }
  )
  const scoped = resolveBranding({ ...values, OS_HOME_SUBDOMAIN: "home" }, ":8443")
  assert.strictEqual(scoped.origins.home, "https://home.example.org:8443")
  assert.strictEqual(scoped.apps.auth!.origin, "https://home.example.org:8443/auth")
  assert.strictEqual(scoped.origins.api, "https://api.example.org:8443")
  assert.throws(() => resolveBranding({ OS_HOME_SUBDOMAIN: "console" }))
  assert.strictEqual(installation.defaultApp, "studio")
  assert.isUndefined(installation.apps.studio)
  const html = documentFor("<head><title>Account</title></head>", installation, "auth")
  assert.include(html, "https://example.org/auth")
  assert.include(html, "&lt;/script&gt;Sign in")
  assert.notInclude(html, "</script>Sign in")
  assert.notInclude(html, "private-value")
  const manifest = JSON.parse(manifestFor("{\"start_url\":\"/auth\"}", installation.apps.auth!))
  assert.strictEqual(manifest.start_url, "/auth")
  assert.include(manifest.icons[0].src, "/public/branding/logo.png")
})

it.effect("delivers validated display defaults through the public installation document", () =>
  Effect.gen(function*() {
    assert.isUndefined(resolveBranding({}).defaults)
    const installation = yield* installationConfig.pipe(
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        HOME_DEFAULT_WALLPAPER: "garden",
        HOME_DEFAULT_DOCK_AUTO_HIDE: "true",
        HOME_DEFAULT_WIDGETS: "false",
        CONSOLE_DEFAULT_LOG_LEVEL: "warning",
        CONSOLE_DEFAULT_TIME_RANGE: "6h",
        SHARE_TEXT_PREVIEW_BYTES: "0",
        SHARE_REQUEST_TIMEOUT_MS: "1000",
        SHARE_PRIVATE_KEY: "private-value"
      })))
    )
    const html = documentFor("<head></head>", installation, "console")
    assert.notInclude(html, "private-value")
    const json = html.split("id=\"os-installation\">")[1]!.split("</script>")[0]!
    assert.deepStrictEqual(Schema.decodeUnknownSync(Schema.fromJsonString(Branding))(json).defaults, {
      wallpaper: "garden",
      dockAutoHide: true,
      widgets: false,
      logLevel: "warning",
      timeRange: "6h",
      textPreviewBytes: 0,
      shareRequestTimeoutMs: 1000
    })
    for (const [key, value] of Object.entries({
      HOME_DEFAULT_DOCK_POSITION: "top",
      HOME_DEFAULT_WIDGETS: "no",
      CONSOLE_DEFAULT_TIME_RANGE: "30d",
      CONSOLE_DEFAULT_LOG_LEVEL: "fatal",
      SHARE_TEXT_PREVIEW_BYTES: "1048577",
      SHARE_PREVIEW_TIMEOUT_MS: "999",
      SHARE_REQUEST_TIMEOUT_MS: "120001"
    })) assert.throws(() => resolveBranding({ [key]: value }), "Invalid " + key)
  }))

it.effect("admits image requests only on installed service endpoints and rejects oversized bodies", () =>
  Effect.gen(function*() {
    const accepts = (path: string, size: number) =>
      acceptsBody(HttpServerRequest.fromWeb(new Request("https://api.example.org" + path, {
        method: "POST",
        body: new Uint8Array(size)
      })))

    const limit = 8 * 1024 * 1024
    assert.isTrue(yield* accepts("/installed/session", limit))
    assert.isTrue(yield* accepts("/installed/worker", limit))
    assert.isFalse(yield* accepts("/installed/worker", limit + 1))
    assert.isFalse(yield* accepts("/installed/worker/other", 65537))
  }))
