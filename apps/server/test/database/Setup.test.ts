/**
 * The first-run setup through its routes, with fakes for Cloudflare, Axiom, Telegram and the model providers.
 */
import { assert, layer } from "@effect/vitest"
import { list } from "@envoyos/ai/Models"
import { unseal } from "@envoyos/applications/Envelope"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { vault } from "@envoyos/identity/Schema"
import * as Pairing from "@envoyos/notifications/TelegramLinks"
import type { SetupApp, SetupState } from "@envoyos/protocol/Setup"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { seedDataApp } from "../fixtures/InstalledSession.ts"
import { setupServer } from "../fixtures/SetupServer.ts"
import { Postgres } from "../setup/Postgres.ts"

const account = "a".repeat(32)

const statusOf = (state: typeof SetupState.Type, step: string) => state.steps.find((item) => item.step === step)

const accepted = (result: unknown) => Response.json({ success: true, errors: [], result })
const refused = (status: number, code: number) =>
  Response.json({ success: false, errors: [{ code, message: "refused" }], result: null }, { status })

// An account whose files bucket exists already. `may` lists what the pasted token is allowed to do.
const cloudflare = (may: ReadonlyArray<"storage" | "tokens">) => (request: Request) => {
  const { pathname } = new URL(request.url)
  const path = pathname.replace("/client/v4", "")
  const buckets = "/accounts/" + account + "/r2/buckets"

  if (path === "/accounts") return accepted([{ id: account, name: "Home" }])
  if (path === "/user/tokens/verify") return accepted({ id: "own-token", status: "active" })
  if (path.startsWith(buckets)) {
    if (!may.includes("storage")) return refused(403, 10000)
    if (request.method === "GET" && path.endsWith("-backups")) return refused(404, 10006)

    return accepted({})
  }
  if (path.endsWith("/permission_groups")) {
    return may.includes("tokens")
      ? accepted([{ id: "write-items", name: "Workers R2 Storage Bucket Item Write" }])
      : refused(403, 10000)
  }
  if (path === "/accounts/" + account + "/tokens") return accepted({ id: "narrow", value: "narrow-value" })

  return refused(404, 7003)
}

layer(Postgres.layer, { timeout: "90 seconds" })("First-run setup", (it) => {
  it.effect("turns one Cloudflare token into two staged buckets and saves them with one host request", () =>
    Effect.gen(function*() {
      const { post, get, requests, report, db, owner, fs, root, key, now } = yield* setupServer(
        cloudflare(["storage", "tokens"])
      )
      const token = "pasted-" + randomUUID()

      assert.deepStrictEqual(yield* post("/cloudflare", { token }), {
        status: 200,
        body: {
          status: "staged",
          account,
          credentials: "separate",
          buckets: [
            { step: "files", bucket: "envoyos-example-test-files", created: false },
            { step: "backups", bucket: "envoyos-example-test-backups", created: true }
          ]
        }
      })

      const cors = requests.find((request) => request.url.endsWith("/envoyos-example-test-files/cors"))
      assert.containsSubset(yield* Effect.promise(async () => cors?.json()), {
        rules: [{ allowed: { origins: ["https://example.test", "https://*.example.test"] } }]
      })

      const staged = yield* get()
      assert.strictEqual(staged.body.host, "online")
      assert.deepStrictEqual(statusOf(staged.body, "files"), {
        step: "files",
        status: "staged",
        summary: "envoyos-example-test-files"
      })
      assert.notInclude(JSON.stringify(staged.body), "narrow")

      const operation = randomUUID()
      assert.deepStrictEqual(yield* post("/apply", { operation }), { status: 200, body: { id: operation } })

      const ticket = unseal(key, yield* fs.readFileString(root + "/in/request"))
      assert.notInclude(ticket, token)
      const secret = sha256Hex("narrow-value")
      assert.containsSubset(JSON.parse(ticket), {
        request: {
          edit: {
            action: "batch",
            revision: 2,
            changes: [
              { provider: "r2", fields: { account, access: "narrow", secret } },
              { provider: "backup", fields: { access: "narrow", secret, retentionDays: "30" } }
            ]
          }
        }
      })

      // The host saved the files and failed the backups.
      const credential = { configured: true, changedAt: now + 1 }
      const open = { configured: false, changedAt: 0 }
      yield* report({
        providers: {
          revision: 3,
          r2: "managed",
          backup: "disabled",
          telegram: "environment",
          axiom: "environment",
          credentials: { r2: credential, backup: open, telegram: open, axiom: open }
        },
        history: [{
          id: operation,
          owner: owner.id,
          at: now + 1,
          action: "configuration batch",
          phase: "complete",
          message: "Saved 1 of 2 settings.",
          results: [
            { provider: "r2", status: "applied", message: "Saved." },
            { provider: "backup", status: "failed", reason: "Rejected", message: "Refused." }
          ]
        }]
      })

      const saved = yield* get()
      assert.strictEqual(statusOf(saved.body, "files")?.status, "done")
      assert.containsSubset(statusOf(saved.body, "backups"), { status: "staged", failure: "Refused." })
      assert.containsSubset(saved.body.apply, { id: operation, phase: "complete" })
      const sealed = db.select().from(vault).where(and(eq(vault.owner, owner.id), eq(vault.service, "setup")))
      assert.deepStrictEqual((yield* sealed).map((row) => row.purpose), ["backups"])

      const skipped = yield* post("/skip", { step: "backups", skipped: true })
      assert.strictEqual(statusOf(skipped.body, "backups")?.status, "skipped")
      assert.lengthOf(yield* sealed, 0)
      assert.isTrue((yield* post("/dismiss", { dismissed: true })).body.dismissed)
    }))

  it.effect("keeps Home on the setup until the owner leaves it", () =>
    Effect.gen(function*() {
      const { get, post } = yield* setupServer(() => new Response("{}", { status: 404 }))
      assert.isFalse((yield* get()).body.open)
      assert.isTrue((yield* post("/open", { open: true })).body.open)
      assert.isTrue((yield* get()).body.open)
      assert.isFalse((yield* post("/open", { open: false })).body.open)
    }))

  it.effect("lists installed and offered apps, and asks the host to install one at a time", () =>
    Effect.gen(function*() {
      const { get, post, report, context, owner, fs, root, key, now } = yield* setupServer(
        () => new Response("{}", { status: 404 })
      )
      const digest = "c".repeat(64)
      const offer = { version: "1.0.0", description: "Notes", publisher: "d".repeat(64) }
      const { installation: { slug: installed } } = yield* seedDataApp("journal", owner).pipe(
        Effect.provideContext(context)
      )
      const catalog = [
        { ...offer, slug: installed, name: "Journal", install: { digest, required: ["jobs"], optional: [] } },
        { ...offer, slug: "tide", name: "Tide", install: { digest, required: ["jobs"], optional: ["search"] } },
        { ...offer, slug: "vault", name: "Vault" }
      ]
      yield* report({ catalog })

      const listed: ReadonlyArray<typeof SetupApp.Type> = (yield* get("/apps")).body
      assert.deepStrictEqual(listed.map(({ slug, origin, digest }) => [slug, origin !== null, digest !== undefined]), [
        [installed, true, false],
        ["tide", false, true],
        ["vault", false, false]
      ])
      assert.deepStrictEqual(listed[1]?.permissions, ["jobs", "search"])

      const { status, body } = yield* post("/apps", { slug: "tide", digest })
      assert.strictEqual(status, 200)
      assert.containsSubset(JSON.parse(unseal(key, yield* fs.readFileString(root + "/in/request"))), {
        request: { action: "install", slug: "tide", digest }
      })

      const receipt = { id: body.id, phase: "running", message: "Downloading the app" }
      yield* report({ catalog, history: [{ ...receipt, owner: owner.id, at: now, action: "install tide" }] })
      assert.deepStrictEqual((yield* get("/apps")).body[1].install, receipt)
      assert.strictEqual((yield* post("/apps", { slug: "tide", digest })).status, 409)
    }))

  it.effect("names the missing Cloudflare permission and shares the pasted token when it may not create others", () =>
    Effect.gen(function*() {
      const token = "pasted-" + randomUUID()
      const denied = yield* setupServer(cloudflare([]))
      assert.deepStrictEqual(yield* denied.post("/cloudflare", { token }), {
        status: 400,
        body: {
          _tag: "Invalid",
          field: "token",
          detail: "The Cloudflare token needs the permission Account > Workers R2 Storage > Edit."
        }
      })

      const { post, buckets } = yield* setupServer(cloudflare(["storage"]))
      assert.containsSubset(yield* post("/cloudflare", { token }), { body: { credentials: "shared" } })
      assert.deepStrictEqual(buckets.map(({ fields }) => fields.access), ["own-token", "own-token"])
      assert.strictEqual(buckets[0].fields.secret, sha256Hex(token))
    }))

  it.effect("creates the missing Axiom datasets, reads their region and names a missing permission", () =>
    Effect.gen(function*() {
      const region = "eu-central-1.aws.edge.axiom.co"
      const { post, requests } = yield* setupServer(async (request) => {
        const { host, pathname } = new URL(request.url)
        if (request.headers.get("authorization") === "Bearer weak") return new Response("{}", { status: 403 })
        if (host === "api.axiom.co") {
          if (request.method === "GET") {
            return Response.json([{
              name: "envoyos-logs",
              kind: "otel:logs:v1",
              edgeDeploymentUrl: "https://" + region
            }])
          }
          const { name, kind } = await request.json()
          return Response.json({ name, kind, edgeDeploymentUrl: "https://" + region })
        }
        if (host !== region) return new Response("{}", { status: 403 })
        if (!pathname.includes("query")) return Response.json({})

        // Axiom finds the probe it just received.
        const trace = /trace_id == '([a-f0-9]+)'/.exec((await request.json()).apl)?.[1]
        return Response.json({ tables: [{ columns: [[trace]] }] })
      })

      const denied = yield* post("/axiom", { token: "weak" })
      assert.strictEqual(denied.body.detail, "The Axiom token needs the permission Datasets: create and read.")

      assert.deepStrictEqual(yield* post("/axiom", { token: "strong" }), {
        status: 200,
        body: {
          region,
          datasets: [
            { signal: "logs", name: "envoyos-logs", created: false },
            { signal: "traces", name: "envoyos-traces", created: true },
            { signal: "metrics", name: "envoyos-metrics", created: true }
          ]
        }
      })
      assert.isTrue(requests.some((request) => new URL(request.url).host === region))
    }))

  it.effect("links the owner's chat through the bot's link and sends it one test message", () =>
    Effect.gen(function*() {
      const answers: Record<string, unknown> = {
        getMe: { id: 123, username: "test_bot", is_bot: true },
        getWebhookInfo: { url: "" },
        sendMessage: { message_id: 1 }
      }
      const { post, get, requests, context } = yield* setupServer((request) => {
        const method = new URL(request.url).pathname.split("/").at(-1) ?? ""

        return Response.json({ ok: true, result: answers[method] })
      }, { TELEGRAM_BOT_TOKEN: "123:test", TELEGRAM_BOT_USERNAME: "test_bot", ENVIRONMENT: "production" })

      const early = yield* post("/telegram/link")
      assert.strictEqual(early.status, 503)
      assert.include(early.body.detail, "Try again in a few seconds")

      answers.getWebhookInfo = { url: "https://api.example.test/integrations/telegram/updates" }
      const link = yield* post("/telegram/link")
      const url = new URL(link.body.url)
      assert.strictEqual(url.origin + url.pathname, "https://t.me/test_bot")
      assert.deepStrictEqual((yield* get("/telegram")).body, { configured: true, username: "test_bot", linked: false })
      assert.strictEqual((yield* post("/telegram/test")).status, 400)

      yield* Pairing.redeem(url.searchParams.get("start") ?? "", { chatId: "617", telegramUserId: "617", name: null })
        .pipe(Effect.provideContext(context))

      assert.isTrue((yield* get("/telegram")).body.linked)
      assert.deepStrictEqual(yield* post("/telegram/test"), { status: 200, body: { sent: true } })
      const sent = requests.filter((request) => request.url.endsWith("/sendMessage"))
      assert.lengthOf(sent, 1)
      assert.containsSubset(yield* Effect.promise(() => sent[0].json()), { chat_id: "617" })
    }))

  it.effect("sets up default models from one key that also serve an app installed later", () =>
    Effect.gen(function*() {
      const price = (id: string, output: number) => ({
        id,
        modalities: { input: ["text", "image"], output: ["text"] },
        cost: { input: 1, output },
        limit: { context: 1000000, output: 64000 },
        tool_call: true,
        structured_output: true
      })
      const catalog = {
        anthropic: {
          models: {
            "claude-opus-5-5": price("claude-opus-5-5", 25),
            "claude-haiku-5-5": price("claude-haiku-5-5", 5)
          }
        }
      }
      const { post, get, context, owner } = yield* setupServer((request) => {
        if (request.url === "https://models.dev/api.json") return Response.json(catalog)
        if (request.headers.get("x-api-key") !== "good") return new Response("{}", { status: 401 })

        return Response.json({ data: [{ id: "claude-opus-5-5" }, { id: "claude-haiku-5-5-20261001" }] })
      })

      const wrong = yield* post("/ai", { provider: "anthropic", key: "bad" })
      assert.containsSubset(wrong, { status: 400, body: { _tag: "Invalid", field: "key" } })
      assert.strictEqual(statusOf((yield* get()).body, "ai")?.status, "notStarted")

      assert.deepStrictEqual(yield* post("/ai", { provider: "anthropic", key: "good" }), {
        status: 200,
        body: {
          provider: "anthropic",
          models: [
            { tier: "smart", profile: "default-smart", model: "claude-opus-5-5", priced: true },
            { tier: "fast", profile: "default-fast", model: "claude-haiku-5-5", priced: true }
          ],
          monthlyLimit: 20000000,
          unserved: []
        }
      })
      assert.strictEqual(statusOf((yield* get()).body, "ai")?.status, "done")

      const { installation } = yield* seedDataApp("journal", owner).pipe(Effect.provideContext(context))
      const principal = { owner: owner.id, apps: [installation.id], trace: randomUUID(), fresh: true }
      const profiles = yield* list(principal).pipe(Effect.provideContext(context))
      const serving = profiles.filter((item) => item.roles.some((role) => role.app === installation.id))
      assert.deepStrictEqual(serving.map((item) => item.name), ["default-smart"])

      // Running it again keeps the limit the owner chose and adds no second key.
      yield* post("/ai", { provider: "anthropic", key: "good", monthlyLimit: 5000000 })
      const again = yield* post("/ai", { provider: "anthropic", key: "good" })
      assert.strictEqual(again.body.monthlyLimit, 5000000)
      const kept = yield* list(principal).pipe(Effect.provideContext(context))
      assert.strictEqual(new Set([...profiles, ...kept].map((item) => item.connection)).size, 1)
    }))

  it.effect("picks installed Ollama models by their abilities and keeps cloud models out", () =>
    Effect.gen(function*() {
      const abilities: Record<string, object> = {
        "big:latest": {
          capabilities: ["completion", "tools"],
          model_info: { "general.architecture": "big", "big.context_length": 131072 }
        },
        "small:latest": { capabilities: ["completion"], model_info: {} },
        "vectors:latest": {
          capabilities: ["embedding"],
          model_info: { "general.architecture": "bert", "bert.context_length": 2048, "bert.embedding_length": 768 }
        }
      }
      const { post } = yield* setupServer(async (request) => {
        if (request.url.endsWith("/api/tags")) {
          return Response.json({
            models: [
              { name: "huge-cloud", size: 1, remote_host: "https://ollama.com" },
              { name: "big:latest", size: 9000 },
              { name: "small:latest", size: 1000 },
              { name: "vectors:latest", size: 200 }
            ]
          })
        }

        return Response.json(abilities[(await request.json()).model])
      })

      const result = yield* post("/ai", { provider: "ollama", baseUrl: "http://172.17.0.1:11434" })
      assert.deepStrictEqual(
        result.body.models.map(({ tier, model }: { tier: string; model: string }) => [tier, model]),
        [["smart", "big:latest"], ["fast", "small:latest"], ["embedding", "vectors:latest"]]
      )

      const named = yield* post("/ai", { provider: "ollama", baseUrl: "http://ollama.local:11434" })
      assert.containsSubset(named, { status: 400, body: { field: "baseUrl" } })
    }))
})
