/**
 * The shared PostgreSQL server: its size, connections and health.
 * @stability unstable
 * @since 0.0.1
 */
import type { PanelSummary } from "@envoyos/protocol/Telemetry"
import type { Format } from "@envoyos/ui/format"
import { useFormat } from "@envoyos/ui/format-provider"
import { CircleAlertIcon, ClockIcon, DatabaseIcon, LayersIcon, PlugIcon, type SystemIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

import { SampleStatus } from "../../../components/RecordLinks.tsx"
import { measurementName } from "../../observability/model/measurements.ts"

const known: Readonly<Record<string, readonly [Icon: SystemIcon, name: string]>> = {
  database_size_bytes: [DatabaseIcon, "EnvoyOS’s own data"],
  database_waiting_locks: [ClockIcon, "Queries waiting"],
  database_migrations_applied: [LayersIcon, "Updates applied"]
}

// The connection row and the ownership warning read these, so they get no row of their own.
const covered = new Set([
  "database_pool_utilization_percent",
  "Active connections",
  "Pool limit",
  "database_connections",
  "database_connection_limit",
  "database_runtime_owned_tables"
])

const reading = (name: string, value: number, format: Format) =>
  name.endsWith("_bytes") ? format.bytes(value) : format.number(value)

/**
 * One row per reading. Tables owned by the runtime role are a mistake in the setup, so they show only as a warning.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatabaseReadings({ summary }: { summary: typeof PanelSummary.Type }) {
  const format = useFormat()
  const { values, freshness, collectedAt } = summary

  const used = values["Active connections"] ?? values.database_connections ?? 0
  const limit = values["Pool limit"] ?? values.database_connection_limit ?? 0
  const owned = values.database_runtime_owned_tables ?? 0
  const missing = freshness === "unavailable"

  return (
    <SettingsList title="Database server" actions={<SampleStatus row={{ freshness, collectedAt }} />}>
      <SettingsRow icon={<PlugIcon />} title="Connections">
        {!missing && limit > 0 && (
          <Progress
            className="hidden w-40 @min-[560px]:flex"
            aria-label="Connections in use"
            value={100 * used / limit}
          />
        )}
        <span className="text-right tabular-nums">
          {missing ? "Unknown" : format.number(used) + " of " + format.number(limit)}
        </span>
      </SettingsRow>
      {Object.entries(values).filter(([name]) => !covered.has(name)).map(([name, value]) => {
        const [Icon, label] = known[name] ?? [DatabaseIcon, measurementName(name)]

        return (
          <SettingsRow key={name} icon={<Icon />} title={label}>
            <span className="tabular-nums">{missing ? "Unknown" : reading(name, value, format)}</span>
          </SettingsRow>
        )
      })}
      {owned > 0 && (
        <SettingsRow
          role="alert"
          icon={<CircleAlertIcon className="text-warning" />}
          title="The database account has too much access"
          hint={format.number(owned) + (owned === 1 ? " table belongs" : " tables belong") +
            " to the account apps run with. It should only read and write data."}
        />
      )}
    </SettingsList>
  )
}
