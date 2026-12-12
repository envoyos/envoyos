import { assert, describe, it } from "@effect/vitest"
import { TideApi } from "@envoyos/tide-domain/Api"
import * as HttpApi from "effect/http-api/HttpApi"
import * as OpenApi from "effect/http-api/OpenApi"

describe("TideApi", () => {
  it("serves every group under /tide", () => {
    const spec = OpenApi.fromApi(TideApi)

    assert.deepStrictEqual(Object.keys(spec.paths).sort(), [
      "/tide/accounts",
      "/tide/accounts/overview",
      "/tide/accounts/{id}",
      "/tide/accounts/{id}/archive",
      "/tide/accounts/{id}/goal",
      "/tide/accounts/{id}/restore",
      "/tide/activity/links",
      "/tide/activity/reading",
      "/tide/activity/searches",
      "/tide/activity/sessions",
      "/tide/activity/timeline",
      "/tide/activity/videos",
      "/tide/ask/check",
      "/tide/ask/conversations",
      "/tide/ask/conversations/{id}",
      "/tide/ask/conversations/{id}/angles/{angleId}/keep",
      "/tide/ask/run",
      "/tide/ask/runs/{id}/cancel",
      "/tide/ask/screenshots",
      "/tide/ask/screenshots/{mediaId}/confirm",
      "/tide/auth/session",
      "/tide/brief",
      "/tide/captures/health",
      "/tide/captures/rebuilds",
      "/tide/cycles",
      "/tide/devices",
      "/tide/devices/me",
      "/tide/devices/pair",
      "/tide/devices/pairings",
      "/tide/devices/{id}",
      "/tide/events",
      "/tide/experiments",
      "/tide/experiments/{id}",
      "/tide/experiments/{id}/abandon",
      "/tide/feeds/mix",
      "/tide/feeds/niche",
      "/tide/feeds/recommendations",
      "/tide/feeds/trends",
      "/tide/ingest",
      "/tide/library/feed",
      "/tide/library/posts",
      "/tide/library/posts/{id}",
      "/tide/library/posts/{id}/thread",
      "/tide/library/saved",
      "/tide/library/trending",
      "/tide/lists/{list}",
      "/tide/mcp/config",
      "/tide/me",
      "/tide/me/photo",
      "/tide/me/storage",
      "/tide/media/{id}",
      "/tide/memory",
      "/tide/memory/context",
      "/tide/memory/history",
      "/tide/memory/{id}",
      "/tide/memory/{id}/accept",
      "/tide/memory/{id}/reject",
      "/tide/memory/{id}/restore",
      "/tide/memory/{id}/retire",
      "/tide/mentions",
      "/tide/mentions/notifications",
      "/tide/models/spend",
      "/tide/models/status",
      "/tide/overlay",
      "/tide/people",
      "/tide/people/waiting",
      "/tide/people/{handle}",
      "/tide/people/{handle}/history",
      "/tide/people/{xUserId}/done",
      "/tide/plan/timing",
      "/tide/plan/week",
      "/tide/results/audience",
      "/tide/results/best-times",
      "/tide/results/by-tag",
      "/tide/results/growth",
      "/tide/results/health",
      "/tide/results/health/today",
      "/tide/results/patterns",
      "/tide/results/posts",
      "/tide/results/posts/{id}",
      "/tide/results/posts/{id}/tags",
      "/tide/results/progress",
      "/tide/results/sources",
      "/tide/security/events",
      "/tide/settings",
      "/tide/suggestions",
      "/tide/suggestions/feedback",
      "/tide/suggestions/{id}",
      "/tide/suggestions/{id}/keep",
      "/tide/suggestions/{id}/media",
      "/tide/suggestions/{id}/media/{mediaId}",
      "/tide/suggestions/{id}/media/{mediaId}/confirm",
      "/tide/suggestions/{id}/note",
      "/tide/suggestions/{id}/posted",
      "/tide/suggestions/{id}/posted/confirm",
      "/tide/suggestions/{id}/posted/reject",
      "/tide/suggestions/{id}/restore",
      "/tide/suggestions/{id}/schedule",
      "/tide/suggestions/{id}/skip",
      "/tide/suggestions/{id}/unschedule",
      "/tide/telegram/link",
      "/tide/telegram/test",
      "/tide/version",
      "/tide/windows"
    ])
  })

  it("gives every endpoint a unique name and route", () => {
    const names: Array<string> = []
    const routes: Array<string> = []
    HttpApi.reflect(TideApi, {
      onGroup: () => {},
      onEndpoint: ({ endpoint, group }) => {
        names.push(`${group.identifier}.${endpoint.identifier}`)
        routes.push(`${endpoint.method} ${endpoint.path}`)
      }
    })

    assert.strictEqual(new Set(names).size, names.length)
    assert.strictEqual(new Set(routes).size, routes.length)
  })
})
