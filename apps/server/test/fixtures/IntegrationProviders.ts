/**
 * Loopback authorization, calendar and analytics endpoints backed by disposable credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Credentials } from "@envoyos/identity/Credentials"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { configs } from "./ServerServices.ts"

/**
 * Starts a scoped HTTP receiver and binds all provider traffic to its loopback port.
 *
 * @stability unstable
 * @category testing
 * @since 0.0.1
 */
export const providerReceiver = Effect.fnUntraced(function*(callback: string) {
  const owner = { owner: OwnerId.make(randomUUID()), fresh: true, trace: randomUUID(), apps: ["alpha", "beta"] }
  const key = randomUUID()
  const otherKey = randomUUID()
  const otherAccount = randomUUID()
  const challenges = new Map<string, string>()
  const clientAuth = new Array<string>()
  const tokens = new Map<string, string>()
  const drive = { authorized: true }
  const refreshes = new Array<string>()
  const writes = new Array<string>()
  const reports = new Array<string>()
  const failures = {
    reportStatus: 200,
    reducedScope: false,
    expireRead: false,
    // Answers the next calendar event listing with 401, as for a token revoked before it expires.
    expireCalendar: false,
    tokenStatus: 200,
    tokenError: undefined as string | undefined,
    // The status of the next event creation. A 5xx leaves the write's outcome unknown.
    createStatus: 200
  }

  const server = createServer((request, response) => {
    const chunks = new Array<Buffer>()

    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => {
      const url = new URL(request.url ?? "/", "http://localhost")
      const path = url.pathname
      const body = Buffer.concat(chunks).toString()
      const token = request.headers.authorization?.slice("Bearer ".length)
      const subject = token && tokens.get(token)

      const reply = (value: unknown, status = 200, headers: Record<string, string> = {}) => {
        response.writeHead(status, { "content-type": "application/json", ...headers })
        response.end(JSON.stringify(value))
      }

      if (request.headers["x-api-key"]?.toString().startsWith("sk-ant-") && path === "/v1/models") {
        return reply({ has_more: false, data: [{ id: "model-id", display_name: "Test model" }] })
      }

      if (request.headers.host === "books.example.com") {
        const issuer = "https://books.example.com"
        if (path === "/.well-known/oauth-protected-resource") {
          return reply({ resource: issuer, authorization_servers: [issuer] })
        }
        if (path === "/.well-known/oauth-authorization-server") {
          return reply({
            issuer,
            authorization_endpoint: issuer + "/authorize",
            token_endpoint: issuer + "/token",
            registration_endpoint: issuer + "/register",
            revocation_endpoint: issuer + "/revoke",
            client_id_metadata_document_supported: true,
            authorization_response_iss_parameter_supported: true,
            scopes_supported: ["books", "offline_access"]
          })
        }
        if (path === "/register") return reply({ client_id: key, token_endpoint_auth_method: "none" }, 201)
        const fields = new URLSearchParams(body)
        if (path === "/token") {
          if (request.headers.authorization) clientAuth.push(request.headers.authorization)
          if (fields.has("client_secret")) clientAuth.push(fields.get("client_id") + ":" + fields.get("client_secret"))
          const code = fields.get("code")
          const refresh = fields.get("refresh_token")
          if (code && sha256Base64Url(fields.get("code_verifier") ?? "") !== challenges.get(code)) return reply({}, 400)
          if (!code && (!refresh || !tokens.has(refresh))) return reply({}, 400)
          if (refresh) {
            refreshes.push(refresh)
            tokens.delete(refresh)
          }
          const next = randomUUID()
          tokens.set(next, "books")
          return reply({
            access_token: key,
            token_type: "Bearer",
            expires_in: 3600,
            refresh_token: next,
            scope: failures.reducedScope ? "offline_access" : "books offline_access"
          })
        }
        if (path === "/revoke") return reply({}, tokens.delete(fields.get("token") ?? "") ? 200 : 400)
        if (path === "/books" && token === key) {
          if (!failures.expireRead) return reply({ title: "Ocean" })
          failures.expireRead = false
          return reply({}, 401)
        }
        return reply({}, 403)
      }
      if (path === "/v1/books/42") {
        if (request.headers["x-library-key"] !== key || request.headers.host !== "library.example.com") {
          return reply({}, 403)
        }
        if (request.method === "PATCH") writes.push(body)
        if (url.searchParams.get("q") === "redirect") {
          response.writeHead(302, { location: "/token" })
          response.end()
          return
        }
        return reply({ book: "Dune", query: url.searchParams.get("q"), password: "hidden" })
      }
      if (path === "/token") {
        const fields = new URLSearchParams(body)
        const code = fields.get("code")
        const refresh = fields.get("refresh_token")
        const account = code ?? (refresh && tokens.get(refresh))

        if (!account) return reply({}, 400)

        if (refresh && failures.tokenStatus !== 200) {
          const headers: Record<string, string> = failures.tokenStatus === 429 ? { "retry-after": "120" } : {}

          return reply(failures.tokenError ? { error: failures.tokenError } : {}, failures.tokenStatus, headers)
        }

        if (
          code && (fields.get("redirect_uri") !== callback ||
            sha256Base64Url(fields.get("code_verifier") ?? "") !== challenges.get(code))
        ) return reply({}, 400)

        if (refresh) {
          refreshes.push(account)
          tokens.delete(refresh)
        }

        const access = randomUUID()
        const next = randomUUID()

        tokens.set(access, account)
        tokens.set(next, account)

        return reply({
          access_token: access,
          refresh_token: next,
          expires_in: 3600,
          scope: account === "mailbox" ?
            "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose" :
            account === "drive"
            ? "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.metadata.readonly"
            : account === "full-drive"
            ? "https://www.googleapis.com/auth/drive"
            : failures.reducedScope
            ? "https://www.googleapis.com/auth/calendar.readonly"
            : "https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.send"
        })
      }

      if (path === "/revoke" && tokens.delete(new URLSearchParams(body).get("token") ?? "")) return reply({})

      if (subject) {
        if (path === "/user") return reply({ id: 42, login: "owner" })
        if (path === "/user/installations/88/repositories") {
          return reply({ repositories: [{ id: 123, full_name: "example/inbox" }] })
        }
        if (path === "/oauth2/v3/userinfo") return reply({ sub: subject })
        if (path === "/gmail/v1/users/me/messages" && url.searchParams.get("q") === "is:unread") {
          return reply({ messages: [{ id: "unread" }] })
        }
        if (path === "/gmail/v1/users/me/messages/unread") return reply({ id: "unread", snippet: "Meet tomorrow?" })
        if (path === "/gmail/v1/users/me/drafts") {
          writes.push(subject)
          return reply({ id: "draft" })
        }
        if (path === "/drive/v3/files") {
          const authorized = url.searchParams.get("fields")?.includes("isAppAuthorized") && drive.authorized
          return reply({
            files: [
              { id: "opened", name: "Opened", isAppAuthorized: authorized },
              { id: "other", name: "Other", isAppAuthorized: false },
              { id: "unknown", name: "Unknown" }
            ]
          })
        }
        if (path === "/calendar/v3/users/me/calendarList") return reply({ items: [{ id: "primary" }] })
        if (path === "/calendar/v3/calendars/primary/events/deleted") return reply({}, 404)

        if (path === "/calendar/v3/calendars/primary/events") {
          if (request.method === "POST") {
            if (failures.createStatus !== 200) {
              const status = failures.createStatus

              failures.createStatus = 200

              return reply({}, status)
            }

            writes.push(subject)

            return reply({ id: "created" })
          }

          if (failures.expireCalendar) {
            failures.expireCalendar = false

            return reply({}, 401)
          }

          if (url.searchParams.get("pageToken") === "second") return reply({ items: [{ id: subject + "-2" }] })

          return reply({ items: [{ id: subject }], nextPageToken: "second" })
        }
      }

      if (token === key || token === otherKey) {
        if (path === "/api/users/@me/") {
          if (failures.reportStatus === 401) return reply({}, 401)

          return reply({ uuid: token === key ? owner.owner : otherAccount, organization: { id: "org" } })
        }
        if (path === "/api/organizations/org/projects/") return reply({ results: [{ id: 11 }, { id: 22 }] })

        if (path === "/api/projects/11/dashboards/" && request.method === "POST") {
          writes.push(body)
          return reply({ id: 42 })
        }
        const project = path.match(/^\/api\/projects\/(\d+)\/query\/$/)?.[1]

        if (project && request.method === "POST") {
          reports.push(project)

          if (failures.reportStatus !== 200) return reply({}, failures.reportStatus)

          return reply({ results: [project] })
        }
      }

      reply({}, 403)
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () => Effect.sync(() => {
      server.closeAllConnections()
      server.close()
    })
  )

  const address = server.address()

  if (!address || typeof address === "string") return yield* Effect.die("Failed to start provider receiver")

  const origin = "http://127.0.0.1:" + address.port
  const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
    FIXTURES: "true",
    TELEGRAM_BOT_TOKEN: "123:" + secretHex(),
    TELEGRAM_BOT_USERNAME: "test_bot",
    DEV_VAULT_KEY: secretHex(),
    GITHUB_CLIENT_ID: randomUUID(),
    GITHUB_CLIENT_SECRET: randomUUID(),
    GITHUB_INSTALLATION_ID: "88",
    GOOGLE_CLIENT_ID: randomUUID(),
    GOOGLE_CLIENT_SECRET: randomUUID(),
    PROVIDER_FIXTURE_ORIGIN: origin,
    ENVIRONMENT: "development"
  }))
  const services = Layer.merge(Credentials.optionalLayer, Layer.fresh(configs)).pipe(
    Layer.provideMerge(settings),
    Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer])
  )

  return {
    owner,
    key,
    otherKey,
    origin,
    services,
    challenges,
    writes,
    refreshes,
    reports,
    failures,
    drive,
    clientAuth
  }
})
