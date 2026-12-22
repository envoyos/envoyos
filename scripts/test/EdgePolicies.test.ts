import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { installationConfig } from "@envoyos/protocol/InstallationConfig"
import { documentFor } from "@envoyos/protocol/Metadata"
import { ConfigProvider, Effect, FileSystem } from "effect"
import type { NetworkInterfaceInfo } from "node:os"

import {
  applyPolicies,
  edgePolicies,
  frontProxies,
  kitSite,
  type RenderedSite,
  scriptHashes
} from "../web/EdgePolicies.ts"

const render = Effect.fnUntraced(function*(domain: string) {
  const fs = yield* FileSystem.FileSystem
  const config = yield* installationConfig.pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({ OS_DOMAIN: domain }))
  )

  const sites: Array<RenderedSite> = []
  for (const id of ["home", "console", "share"] as const) {
    const source = yield* fs.readFileString("apps/" + id + "/index.html")
    sites.push({ id, html: documentFor(source, config, id) })
  }
  sites.push({ id: "uikit", html: yield* fs.readFileString("apps/uikit/index.html") })

  const template = yield* fs.readFileString("infrastructure/portable/Caddyfile")
  const policies = edgePolicies(config, sites, "https://bucket.s3.eu-west-1.amazonaws.com")
  const edge = applyPolicies(
    [template, kitSite(config.domain)].join("\n").replaceAll("{$DOMAIN}", config.domain).replaceAll(
      "{$HOME_HOST}",
      new URL(config.origins.home).host
    ),
    policies
  )

  return { edge, policies, sites }
})

// Top-level blocks whose address starts with http://, with their bodies.
function siteBlocks(edge: string) {
  const blocks: Array<{ address: string; body: string }> = []
  let depth = 0
  let current: { address: string; body: string } | undefined

  for (const line of edge.split("\n")) {
    if (depth === 0 && /^http:\/\/\S* \{$/.test(line.trim())) current = { address: line.trim(), body: "" }
    else if (current) current.body += line + "\n"

    const structure = line.replace(/\{[^\s{}]*\}/g, "")
    depth += structure.split("{").length - structure.split("}").length
    if (depth === 0 && current) {
      blocks.push(current)
      current = undefined
    }
  }

  return blocks
}

const scriptSources = (policy: string) =>
  policy.split(";").map((directive) => directive.trim()).find((directive) => directive.startsWith("script-src ")) ??
    ""

it.effect("fills every security placeholder from the documents the edge serves", () =>
  Effect.gen(function*() {
    const { edge, policies, sites } = yield* render("example.com")

    assert.notMatch(edge, /\{\$(CSP_|HSTS|PERMISSIONS_POLICY)/)

    const blocks = siteBlocks(edge)
    assert.isAtLeast(blocks.length, 8)
    for (const { address, body } of blocks) {
      assert.include(body, "import security", address + " imports the security headers")
    }

    const policy = (key: string) => policies[key] ?? ""
    const home = sites.find((site) => site.id === "home")!
    assert.isNotEmpty(scriptHashes(home.html))

    for (const { id, html } of sites) {
      const keys = id === "home" ? ["{$CSP_HOME}", "{$CSP_AUTH}"] : ["{$CSP_" + id.toUpperCase() + "}"]
      for (const key of keys) {
        assert.include(edge, "Content-Security-Policy \"" + policy(key) + "\"", key + " is sent")
        for (const hash of scriptHashes(html)) assert.include(scriptSources(policy(key)), hash, key + " allows " + hash)
      }
    }

    for (const [key, value] of Object.entries(policies)) {
      if (!key.startsWith("{$CSP_") || key === "{$CSP_FRAME}") continue

      assert.notMatch(scriptSources(value), /'unsafe-(inline|eval)'/, key)
      assert.include(value, "frame-ancestors 'none'", key)
    }
    assert.include(policy("{$CSP_FRAME}"), "frame-ancestors https://example.com")
    assert.include(policy("{$CSP_SHARE}"), "https://bucket.s3.eu-west-1.amazonaws.com")
    assert.include(edge, "Strict-Transport-Security \"max-age=31536000\"")
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("sends no HSTS for a private localhost installation", () =>
  Effect.gen(function*() {
    const { edge, policies } = yield* render("workspace.localhost")

    assert.strictEqual(policies["{$HSTS}"], "")
    assert.notInclude(edge, "Strict-Transport-Security")
  }).pipe(Effect.provide(NodeServices.layer)))

it("trusts only the network that carries the default route as a front proxy", () => {
  const routes = [
    "Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT",
    "eth1\t0012A8C0\t00000000\t0001\t0\t0\t0\t00FFFFFF\t0\t0\t0",
    "eth0\t00000000\t010011AC\t0003\t0\t0\t0\t00000000\t0\t0\t0",
    "eth0\t000011AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0"
  ].join("\n")
  const ipv4 = (cidr: string): NetworkInterfaceInfo => ({
    address: cidr.split("/")[0]!,
    netmask: "",
    family: "IPv4",
    mac: "02:42:ac:11:00:03",
    internal: false,
    cidr
  })
  const ipv6 = (cidr: string, scopeid = 0): NetworkInterfaceInfo => ({ ...ipv4(cidr), family: "IPv6", scopeid })
  const interfaces = {
    eth0: [ipv4("172.17.0.3/16"), ipv6("fd00::3/64"), ipv6("fe80::1/64", 2)],
    // An app's routing network is internal, so it has no default route.
    eth1: [ipv4("192.168.18.2/24")]
  }

  assert.deepStrictEqual(frontProxies(routes, interfaces), ["172.17.0.3/16", "fd00::3/64"])
  assert.deepStrictEqual(frontProxies(routes.split("\n").slice(0, 2).join("\n"), interfaces), [])
})
