/**
 * Personal widgets store their own content. Installed apps retain ownership of
 * their descriptions, so removing an app also removes its links from Home.
 * @stability unstable
 * @since 0.0.1
 */
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import type { Atom } from "effect/reactivity"

import type { homeAtom } from "../../../atoms/home.ts"
import { safeLink } from "./desktop.ts"

type Dashboard = Extract<Atom.Type<typeof homeAtom>, { _tag: "Success" }>["value"]
type App = Dashboard["apps"][number]

/** @internal */
export type Contribution = NonNullable<NonNullable<App["desktop"]>["widgets"]>[number]

/**
 * One Summary count. `value` is empty while the count is unknown.
 * @internal
 */
export type Counter = { id: "inbox" | "approvals" | "runs"; name: string; value: string }

/** @internal */
export type Widget =
  { id: string; name: string } &
  (
    | {
      source: "app"
      widget: Contribution
      origin: string
      installation?: InstallationId | undefined
      revision?: number | undefined
    }
    | { source: "system"; counters?: ReadonlyArray<Counter> }
    | { source: "personal"; widget: PersonalWidget }
  )

/**
 * The widgets the installation offers. Without a summary, `reserve` keeps the Summary widget in place with empty
 * counters, so the desktop does not shift while the summary loads or the server is unreachable.
 * @internal
 */
export function installationWidgets(summary: Dashboard | null, unread: number, reserve: boolean): Array<Widget> {
  const widgets: Array<Widget> = [{ source: "system", id: "calendar", name: "Calendar" }]
  if (!summary && !reserve) return widgets

  widgets.push({
    source: "system",
    id: "activity",
    name: "Summary",
    counters: [
      { id: "inbox", name: "Unread", value: summary ? String(unread) : "" },
      { id: "approvals", name: "Approvals", value: summary ? String(summary.approvals.length) : "" },
      { id: "runs", name: "Recent activity", value: summary ? String(summary.runs.length) : "" }
    ]
  })
  if (!summary) return widgets

  for (const app of summary.apps) {
    for (const widget of app.desktop?.widgets ?? []) {
      widgets.push({
        source: "app",
        id: (app.manifest ?? app.id) + ":" + widget.id,
        name: app.name + " " + widget.name,
        installation: app.installation,
        revision: app.revision,
        origin: app.origin ?? "https://" + app.host,
        widget
      })
    }
  }

  return widgets
}

const title = Schema.NonEmptyString.check(Schema.isMaxLength(64))
const fields = { id: Schema.String.check(Schema.isPattern(/^personal\/[a-f\d-]{36}$/)), name: title }
const date = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/),
  Schema.makeFilter((value) => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value))
)

/** @internal */
export const timeZones = ["UTC", ...Intl.supportedValuesOf("timeZone")]

/** @internal */
export const personalWidget = Schema.Union([
  Schema.Struct({
    ...fields,
    kind: Schema.Literal("note"),
    text: Schema.NonEmptyString.check(Schema.isMaxLength(1000))
  }),
  Schema.Struct({ ...fields, kind: Schema.Literal("countdown"), date }),
  Schema.Struct({
    ...fields,
    kind: Schema.Literal("clock"),
    zone: Schema.String.check(Schema.makeFilter((value) => timeZones.includes(value)))
  }),
  Schema.Struct({
    ...fields,
    kind: Schema.Literal("links"),
    links: Schema.Array(Schema.Struct({
      name: title,
      href: Schema.String.check(Schema.isMaxLength(2048), Schema.makeFilter((value) => !!safeLink(value)))
    })).check(Schema.isMinLength(1), Schema.isMaxLength(6))
  })
])

/** @internal */
export type PersonalWidget = typeof personalWidget.Type

/** @internal */
export function decodeWidgets(content: string) {
  const parsed = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(Schema.Unknown)))(content)
  if (parsed._tag === "None") return []

  // Time zone catalogs can differ across the owner's devices.
  return parsed.value.filter(Schema.is(personalWidget))
}
