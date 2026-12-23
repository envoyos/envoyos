/**
 * Tests application config validation, public brand images and request body admission.
 */
import { assert, it } from "@effect/vitest"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { ReleaseAction } from "@envoyos/protocol/Installation"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import { documentFor, manifestFor } from "@envoyos/protocol/Metadata"
import { Branding } from "@envoyos/sdk/Branding"
import { Manifest } from "@envoyos/sdk/Manifest"
import { preferenceDefinition } from "@envoyos/settings/Definitions"
import { validatePayload } from "@envoyos/workflows/Installed"
import { Cause, ConfigProvider, Effect, Exit, Result, Schema } from "effect"
import { HttpServerRequest } from "effect/http"

import { applications } from "../../src/config/Applications.ts"
import { publicPng } from "../../src/modules/identity/BrandAssets.ts"
import { bodyAdmission } from "../../src/platform/http/Body.ts"
import { alpha, beta, domain } from "../fixtures/Applications.ts"

const rejectedKey = (values: Record<string, string>) => {
  const branding = resolveBranding(values)

  return Result.isFailure(branding) ? branding.failure.key : undefined
}

it("requires agent capabilities without letting a template grant a binding", () => {
  const agent = { name: "digest", description: "Digest", instructions: "Summarize", operations: ["gmail.list"] }
  const manifest = {
    format: 1,
    id: "mail",
    profile: "data",
    name: "Mail",
    description: "Mail",
    version: "1.0.0",
    surfaces: ["api"],
    database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
    capabilities: { required: ["agents.run", "intelligence.use"], optional: ["connections.execute"] },
    agents: [agent]
  }
  const decode = Schema.decodeUnknownOption(Manifest, { onExcessProperty: "error" })
  const valid = (value: unknown) => decode(value)._tag === "Some"

  assert.isTrue(valid(manifest))
  assert.isFalse(valid({ ...manifest, agents: [agent, agent] }))
  assert.isFalse(valid({ ...manifest, agents: [{ ...agent, grants: [] }] }))
  assert.isFalse(valid({ ...manifest, capabilities: { ...manifest.capabilities, optional: [] } }))
})

it("validates signed MCP declarations independently from storage collections", () => {
  const prompt = { name: "reply", description: "Draft", template: "Reply to {{recipient}}", arguments: ["recipient"] }
  const manifest = {
    format: 1,
    id: "mail",
    profile: "data",
    name: "Mail",
    description: "Mail",
    version: "1.0.0",
    surfaces: ["api"],
    database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
    capabilities: { required: ["mcp.prompts", "mcp.skills"], optional: [] },
    mcp: { prompts: [prompt] }
  }
  const valid = Schema.is(Manifest)
  assert.isTrue(valid(manifest))
  assert.isFalse(valid({ ...manifest, capabilities: { required: [], optional: [] } }))
  assert.isFalse(valid({ ...manifest, mcp: { prompts: [prompt, prompt] } }))
  assert.isFalse(valid({ ...manifest, mcp: { prompts: [{ ...prompt, arguments: [] }] } }))
  assert.isFalse(
    valid({
      ...manifest,
      mcp: {
        skills: [{
          name: "mail",
          description: "Mail",
          instructions: "Read",
          files: [{ path: "../notes.md", text: "Private" }]
        }]
      }
    })
  )
})

it("rejects conflicting ownership even if one app is disabled", () => {
  const refusal = (...input: Parameters<typeof applications>) =>
    Result.match(applications(...input), { onSuccess: () => undefined, onFailure: (error) => error.reason })

  assert.strictEqual(refusal(domain, [alpha, { ...beta, host: alpha.host }], ["beta"]), "DuplicateHost")
  assert.strictEqual(refusal(domain, [{ ...alpha, host: "auth." + domain }]), "DuplicateHost")
  assert.strictEqual(refusal(domain, [{ ...alpha, host: "*." + domain }]), "InvalidHost")
  for (const id of ["home", "os", "alpha-"]) {
    assert.isDefined(refusal(domain, [{ ...alpha, id }]))
    assert.strictEqual(rejectedKey({ HOME_DEFAULT_APP: id }), "HOME_DEFAULT_APP")
  }

  assert.strictEqual(refusal(domain, [{ ...alpha, modelRoles: ["_draft"] }]), "Malformed")
  assert.deepStrictEqual(applications(domain, [alpha, beta], ["beta"]), Result.succeed([alpha]))
})

it("keeps public documents and manifests scoped to enabled applications", () => {
  assert.isFalse(Schema.is(ReleaseAction)({ action: "enable", app: "studio" }))
  const values = {
    OS_DOMAIN: "example.org",
    STUDIO_NAME: "Social",
    HOME_DEFAULT_APP: "studio",
    STUDIO_AUDIT_IP_SALT: "private-value"
  }
  const installation = Result.getOrThrow(resolveBranding(
    { ...values, AUTH_SEO_TITLE: "</script>Sign in", OS_ICON: "/branding/logo.png", OS_ASSET_REVISION: "first" }
  ))
  const scoped = Result.getOrThrow(resolveBranding({ ...values, OS_HOME_SUBDOMAIN: "home" }, ":8443"))
  assert.strictEqual(scoped.origins.home, "https://home.example.org:8443")
  assert.strictEqual(scoped.apps.auth!.origin, "https://home.example.org:8443/auth")
  assert.strictEqual(scoped.origins.api, "https://api.example.org:8443")
  assert.strictEqual(scoped.origins.uikit, "https://ui.example.org:8443")
  assert.strictEqual(rejectedKey({ OS_HOME_SUBDOMAIN: "console" }), "OS_HOME_SUBDOMAIN")
  assert.strictEqual(installation.defaultApp, "studio")
  assert.isUndefined(installation.apps.studio)
  const html = documentFor(
    "<head><title>Account</title></head><body><div id=\"root\"></div></body>",
    installation,
    "auth"
  )
  const icons = Result.getOrThrow(resolveBranding({
    OS_ICON: "/branding/a.png",
    HOME_LOGO: "/branding/b.png",
    OS_ASSET_REVISION: "/branding/a.png:first,/branding/b.png:second"
  }))
  assert.strictEqual(icons.apps.home!.icon, "/public/branding/a.png?v=first")
  assert.strictEqual(icons.apps.home!.logo, "/public/branding/b.png?v=second")
  assert.include(html, "<svg aria-hidden")
  assert.include(html, "data-launch role=\"status\"")
  assert.include(html, "src=\"/public/branding/logo.png?v=first&amp;size=180\"")
  assert.include(html, "https://example.org/auth")
  assert.include(html, "&lt;/script&gt;Sign in")
  assert.notInclude(html, "</script>Sign in")
  assert.notInclude(html, "private-value")
  const manifest = JSON.parse(manifestFor("{\"start_url\":\"/auth\"}", installation.apps.auth!))
  assert.strictEqual(manifest.start_url, "/auth")
  assert.include(manifest.icons[0].src, "/public/branding/logo.png")
})

it("reads passkey availability from installation settings", () => {
  assert.isTrue(Result.getOrThrow(resolveBranding({})).passkeys)
  assert.isFalse(Result.getOrThrow(resolveBranding({ OS_PASSKEYS: "off" })).passkeys)
  assert.strictEqual(rejectedKey({ OS_PASSKEYS: "false" }), "OS_PASSKEYS")
})

it.effect("delivers validated display defaults through the public installation document", () =>
  Effect.gen(function*() {
    assert.isUndefined(Result.getOrThrow(resolveBranding({})).defaults)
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
    })) assert.strictEqual(rejectedKey({ [key]: value }), key)
  }))

it("admits large bodies only on installed service endpoints that present a bearer token", () => {
  const bearer = { authorization: "Bearer " + "a".repeat(32) }
  const admission = (path: string, size: number, headers: Record<string, string> = bearer) =>
    bodyAdmission(HttpServerRequest.fromWeb(new Request("https://api.example.org" + path, {
      method: "POST",
      headers: { ...headers, "content-length": String(size) }
    })))

  const limit = 8 * 1024 * 1024
  assert.deepStrictEqual(admission("/installed/session", limit), { limit, reserve: limit })
  assert.deepStrictEqual(admission("/installed/worker", limit), { limit, reserve: limit })
  assert.strictEqual(admission("/installed/worker", limit + 1), "TooLarge")
  assert.strictEqual(admission("/installed/worker", 65537, {}), "TooLarge")
  assert.strictEqual(admission("/installed/worker", 65537, { ...bearer, cookie: "__Host-system=a" }), "TooLarge")
  assert.strictEqual(admission("/installed/worker/other", 65537), "TooLarge")
})

it("holds browser telemetry from Home and Share to one batch size", () => {
  const admission = (path: string, size: number) =>
    bodyAdmission(HttpServerRequest.fromWeb(new Request("https://api.example.org" + path, {
      method: "POST",
      headers: { cookie: "__Host-system=a", "content-length": String(size) }
    })))

  for (const path of ["/system/telemetry/browser", "/telemetry/browser"]) {
    assert.notStrictEqual(admission(path, 16 * 1024), "TooLarge")
    assert.strictEqual(admission(path, 16 * 1024 + 1), "TooLarge")
  }
})

it("revalidates old artwork and keeps conditional responses bodyless", () => {
  const image = { png: new Uint8Array([1]), etag: "\"abc\"" }
  const response = publicPng(image, "\"old\"", 86400)
  assert.strictEqual(response.status, 200)
  assert.strictEqual(response.headers["cache-control"], "public, max-age=86400")
  assert.strictEqual(response.headers.etag, image.etag)
  const same = publicPng(image, "\"old\", W/\"abc\"", 86400)
  assert.strictEqual(same.status, 304)
  assert.strictEqual(same.body._tag, "Empty")
  assert.strictEqual(publicPng(image, undefined, 0).headers["cache-control"], "public, no-cache")
})

it("admits full UTF-8 preference documents only at matching UI write endpoints", () => {
  const schema = preferenceDefinition("system", "ui.home")!.schema
  const capacity = 256 * 1024 - Buffer.byteLength(JSON.stringify({ note: "" }))
  const text = "界".repeat(Math.floor(capacity / 3)) + "a".repeat(capacity % 3)
  const value = { version: 1, values: { note: text } }
  assert.strictEqual(Buffer.byteLength(JSON.stringify(value.values)), 256 * 1024)
  assert.isTrue(Schema.is(schema)(value))
  assert.isFalse(Schema.is(schema)({ ...value, values: { note: text + "b" } }))

  const body = JSON.stringify({ scope: "owner", revision: 7, value })
  const accepts = (path: string, app = "system", payload = body, cookie = "__Host-" + app + "=a") =>
    bodyAdmission(
      HttpServerRequest.fromWeb(new Request("https://api.example.org" + path, {
        method: "POST",
        headers: { cookie, "content-length": String(Buffer.byteLength(payload)) }
      })),
      app
    ) !== "TooLarge"

  assert.isTrue(accepts("/system/settings/ui.home"))
  assert.isTrue(accepts("/system/settings/ui.console"))
  assert.isTrue(accepts("/alpha/settings/ui.alpha", "alpha"))
  assert.isFalse(accepts("/system/settings/ui.home", "system", body, ""))
  assert.isFalse(accepts("/system/settings/ui.home/reset"))
  assert.isFalse(accepts("/system/settings/ui.home.extra"))
  assert.isFalse(accepts("/alpha/settings/ui.beta", "alpha"))
  assert.isFalse(accepts("/unregistered/settings/ui.unregistered"))
  assert.isFalse(accepts("/system/settings/ui.home", "system", "a".repeat(257 * 1024 + 1)))
})

it.effect("a malformed output schema is a defect, not Invalid", () =>
  Effect.gen(function*() {
    const exit = yield* Effect.exit(validatePayload({ $ref: "#/$defs/missing" }, {}))

    assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
    assert.isFalse(Exit.isFailure(exit) && Cause.hasFails(exit.cause))
  }))
