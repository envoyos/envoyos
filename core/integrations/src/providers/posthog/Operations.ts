/**
 * Reviewed PostHog operations. The project segment always comes from the saved binding.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, limit, operation, timestamp, title } from "../Contract.ts"

const provider = "posthog"

const target = "project"

const host = ""

const base = (project: string) => "/api/projects/" + project + "/"

const resources = [
  ["dashboards", "dashboard", "dashboards"],
  ["insights", "insight", "insights"],
  ["flags", "feature_flag", "feature_flags"],
  ["cohorts", "cohort", "cohorts"],
  ["actions", "action", "actions"],
  ["annotations", "annotation", "annotations"],
  ["events", "event_definition", "event_definitions"],
  ["properties", "property_definition", "property_definitions"],
  ["experiments", "experiment", "experiments"],
  ["surveys", "survey", "surveys"],
  ["persons", "person", "persons"],
  ["earlyAccess", "early_access_feature", "early_access_feature"],
  ["alerts", "alert", "alerts"],
  ["datasets", "dataset", "datasets"],
  ["warehouseTables", "warehouse_table", "warehouse_tables"],
  ["dashboardTemplates", "dashboard_template", "dashboard_templates"],
  ["recordingPlaylists", "session_recording_playlist", "session_recording_playlists"],
  ["notebooks", "notebook", "notebooks", false],
  ["releases", "feature_flag", "releases", false],
  ["webExperiments", "experiment", "web_experiments", false],
  ["datasetItems", "dataset", "dataset_items", false],
  ["qualityChecks", "query", "data_quality_checks", false]
] as const

const list = Schema.Struct({ limit, search: Schema.optionalKey(title) })

const page = Schema.Struct({ results: Schema.Array(Schema.JsonObject) })

const byId = Schema.Struct({ id: identifier })

const collections = resources.flatMap(([name, scope, route, search = true]) => {
  const scopes = [scope + ":read"]
  const resource = route.replaceAll("_", " ")

  return [
    operation({
      provider,
      host,
      target,
      scopes,
      risk: "read",
      name: "posthog." + name + ".list",
      description: "List " + resource + " for the bound project.",
      input: search ? list : Schema.Struct({ limit }),
      output: page,
      paged: true,
      request: (project, input) => ({
        path: base(project) + route + "/",
        query: {
          limit: input.limit,
          search: "search" in input && typeof input.search === "string" ? input.search : undefined
        }
      })
    }),

    operation({
      provider,
      host,
      target,
      scopes,
      risk: "read",
      name: "posthog." + name + ".get",
      description: "Fetch a single record from " + resource + " by its identifier.",
      input: byId,
      request: (project, { id }) => ({ path: base(project) + route + "/" + id + "/" })
    })
  ]
})

const mutable = [
  ["dashboards", "dashboard", "dashboards"],
  ["annotations", "annotation", "annotations"],
  ["insights", "insight", "insights"],
  ["flags", "feature_flag", "feature_flags"],
  ["cohorts", "cohort", "cohorts"],
  ["experiments", "experiment", "experiments"],
  ["surveys", "survey", "surveys"]
] as const

const remove = mutable.map(([name, scope, route]) => operation({
  provider,
  host,
  target,
  scopes: [scope + ":write"],
  risk: "delete",
  name: "posthog." + name + ".delete",
  description: "Delete one record from " + route.replaceAll("_", " ") + ".",
  input: byId,
  request: (project, { id }) => ({ method: "DELETE", path: base(project) + route + "/" + id + "/" })
}))

const rename = mutable.filter(([name]) => name !== "annotations").map(([name, scope, route]) => operation({
  provider,
  host,
  target,
  scopes: [scope + ":write"],
  risk: "write",
  name: "posthog." + name + ".rename",
  description: "Rename one record in " + route.replaceAll("_", " ") + ".",
  input: Schema.Struct({ id: identifier, name: title }),
  request: (project, { id, name }) => ({
    method: "PATCH",
    path: base(project) + route + "/" + id + "/",
    body: { name }
  })
}))

const summary =
  "SELECT toDate(timestamp) AS day, count() AS events, uniq(person_id) AS people FROM events WHERE timestamp >= now() - INTERVAL 7 DAY GROUP BY day ORDER BY day"

const reports = [
  ["summary", "Get daily event and visitor counts over the last seven days.", summary],
  [
    "topEvents",
    "Get the 25 most frequent events over the last seven days.",
    "SELECT event, count() AS total FROM events WHERE timestamp >= now() - INTERVAL 7 DAY GROUP BY event ORDER BY total DESC LIMIT 25"
  ],
  [
    "pages",
    "List the 25 most visited pages over the last seven days.",
    "SELECT properties.$pathname AS page, count() AS views FROM events WHERE event = '$pageview' AND timestamp >= now() - INTERVAL 7 DAY GROUP BY page ORDER BY views DESC LIMIT 25"
  ],
  [
    "referrers",
    "Compare referral domains over the last seven days.",
    "SELECT properties.$referring_domain AS domain, count() AS views FROM events WHERE event = '$pageview' AND timestamp >= now() - INTERVAL 7 DAY GROUP BY domain ORDER BY views DESC LIMIT 25"
  ]
] as const

const query = (project: string, text: string) => ({
  path: base(project) + "query/",
  method: "POST" as const,
  body: { query: { kind: "HogQLQuery", query: text } }
})

const table = Schema.Struct({ results: Schema.Array(Schema.Json) })

/**
 * Project-specific reports, schema discovery, content, flags and analytics.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const posthog = [
  ...collections,
  ...rename,
  ...remove,
  ...reports.map(([name, description, text]) => operation({
    provider,
    host,
    target,
    scopes: ["query:read"],
    risk: "read",
    name: "posthog.analytics." + name,
    description,
    input: empty,
    output: table,
    request: (project) => query(project, text)
  })),

  operation({
    provider,
    host,
    target,
    scopes: ["query:read"],
    risk: "read",
    name: "posthog.analytics.query",
    description: "Run a project-scoped HogQL query. Grant separately from predefined reports.",
    input: Schema.Struct({ query: Schema.NonEmptyString.check(Schema.isMaxLength(16384)) }),
    output: table,
    request: (project, input) => query(project, input.query)
  }),

  operation({
    provider,
    host,
    target,
    scopes: ["dashboard:write"],
    risk: "write",
    name: "posthog.dashboards.create",
    description: "Create a dashboard with an optional description.",
    input: Schema.Struct({ name: title, description: Schema.optionalKey(title) }),
    request: (project, body) => ({ method: "POST", path: base(project) + "dashboards/", body })
  }),

  operation({
    provider,
    host,
    target,
    scopes: ["annotation:write"],
    risk: "write",
    name: "posthog.annotations.create",
    description: "Mark a deployment or milestone on a project timeline.",
    input: Schema.Struct({ content: title, date_marker: timestamp }),
    request: (project, body) => ({
      method: "POST",
      path: base(project) + "annotations/",
      body: { ...body, scope: "project" }
    })
  }),

  operation({
    provider,
    host,
    target,
    scopes: ["feature_flag:write"],
    risk: "write",
    name: "posthog.flags.create",
    description: "Create an inactive feature flag with an explicit rollout percentage.",
    input: Schema.Struct({
      key: identifier,
      name: title,
      rollout: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 }))
    }),
    request: (project, { key, name, rollout }) => ({
      method: "POST",
      path: base(project) + "feature_flags/",
      body: { key, name, active: false, filters: { groups: [{ properties: [], rollout_percentage: rollout }] } }
    })
  }),

  operation({
    provider,
    host,
    target,
    scopes: ["feature_flag:write"],
    risk: "publish",
    name: "posthog.flags.setActive",
    description: "Enable or disable a feature flag for its configured audience.",
    input: Schema.Struct({ id: identifier, active: Schema.Boolean }),
    request: (project, { id, active }) => ({
      method: "PATCH",
      path: base(project) + "feature_flags/" + id + "/",
      body: { active }
    })
  }),

  operation({
    provider,
    host,
    target,
    scopes: ["insight:write"],
    risk: "write",
    name: "posthog.insights.create",
    description: "Save a trend for one event in the bound project.",
    input: Schema.Struct({ name: title, event: title }),
    request: (project, { name, event }) => ({
      method: "POST",
      path: base(project) + "insights/",
      body: {
        name,
        query: { kind: "InsightVizNode", source: { kind: "TrendsQuery", series: [{ kind: "EventsNode", event }] } }
      }
    })
  })
]
