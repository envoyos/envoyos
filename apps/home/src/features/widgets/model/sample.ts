/**
 * The Home summary the widget gallery's samples show. It is fixed, so what the gallery shows never depends on the
 * preview's made-up world. Ids, run titles and statuses take the forms the server sends: a run's title is its job and its status the raw
 * run state.
 * @stability unstable
 * @since 0.0.1
 */
import type { dashboard } from "@envoyos/api/Dashboard"
import type { HttpApiEndpoint } from "effect/http-api"

type Summary = HttpApiEndpoint.Success<typeof dashboard.endpoints.home>["Type"]

const minute = 60_000

/**
 * The sample summary at `now`: a few notices, runs and approvals from three apps, and one machine.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const sample = (now: number): Summary => ({
  apps: [],
  inbox: [
    {
      id: "6f1c2a40-0000-4000-8000-000000000001",
      app: "Journal",
      title: "Weekly review is ready",
      updated: now - 12 * minute,
      status: "Unread"
    },
    {
      id: "6f1c2a40-0000-4000-8000-000000000002",
      app: "Recipes",
      title: "Three meals planned",
      updated: now - 95 * minute,
      status: "Unread"
    },
    {
      id: "6f1c2a40-0000-4000-8000-000000000003",
      app: "Photos",
      title: "Album shared with Sam",
      updated: now - 300 * minute,
      status: "Read"
    }
  ],
  runs: [
    {
      id: "6f1c2a40-0000-4000-8000-000000000011",
      app: "Photos",
      title: "photos.thumbnails",
      updated: now - 4 * minute,
      status: "running"
    },
    {
      id: "6f1c2a40-0000-4000-8000-000000000012",
      app: "Journal",
      title: "journal.weekly",
      updated: now - 40 * minute,
      status: "completed"
    },
    {
      id: "6f1c2a40-0000-4000-8000-000000000013",
      app: "Recipes",
      title: "recipes.import",
      updated: now - 180 * minute,
      status: "failed"
    }
  ],
  approvals: [
    {
      id: "6f1c2a40-0000-4000-8000-000000000021",
      app: "Journal",
      title: "Send the weekly digest",
      updated: now - 8 * minute,
      status: "Pending"
    }
  ],
  machines: [{
    id: "6f1c2a40-0000-4000-8000-000000000031",
    name: "Home server",
    heartbeat: now - 20_000,
    draining: false
  }]
})
