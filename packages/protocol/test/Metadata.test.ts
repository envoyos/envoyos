import { assert, describe, it } from "@effect/vitest"

import type { Branding } from "../src/Branding.ts"
import { documentFor } from "../src/Metadata.ts"

const installation: Branding = {
  domain: "example.com",
  name: "EnvoyOS",
  locale: "en",
  timeZone: "UTC",
  theme: "light",
  customName: false,
  developerTools: false,
  passkeys: true,
  origins: {
    home: "https://example.com",
    account: "https://account.example.com",
    console: "https://console.example.com",
    api: "https://api.example.com",
    share: "https://share.example.com",
    mcp: "https://mcp.example.com",
    uikit: "https://uikit.example.com"
  },
  apps: {
    notes: {
      id: "notes",
      name: "Notes",
      shortName: "Notes",
      origin: "https://notes.example.com"
    }
  }
}

const source = "<html lang=\"en\"><head><title>Notes &amp; Tasks</title>" +
  "<meta name=\"description\" content=\"Lists &amp; reminders\">" +
  "<meta property=\"og:title\" content=\"\"></head><body><div id=\"root\"></div></body></html>"

describe("documentFor", () => {
  it("keeps a source title that is already escaped", () => {
    const html = documentFor(source, installation, "notes")

    assert.include(html, "<title>Notes &amp; Tasks</title>")
    assert.include(html, "<meta property=\"og:title\" content=\"Notes &amp; Tasks\">")
  })

  it("keeps a source description that is already escaped", () => {
    const html = documentFor(source, installation, "notes")

    assert.include(html, "<meta name=\"description\" content=\"Lists &amp; reminders\">")
  })
})
