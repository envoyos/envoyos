/**
 * These preferences use the host's review, restart and rollback flow.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type ConfigurationEdit,
  configurationPlan,
  type HostProviders,
  serviceDefaults,
  ServiceSettings
} from "@envoyos/protocol/HostProviders"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { deliveryAtom } from "../../observability/atoms/telemetry.ts"

function ExportStatus() {
  const result = useAtomValue(deliveryAtom("1h"))
  const refresh = useAtomRefresh(deliveryAtom("1h"))
  useEffect(() => {
    const timer = setInterval(refresh, 20000)
    return () => clearInterval(timer)
  }, [refresh])
  if (result._tag === "Initial") {
    return (
      <Skeleton loading label="Checking delivery">
        <p>Since startup, 1,000 exported and 0 dropped.</p>
      </Skeleton>
    )
  }
  if (result._tag === "Failure") {
    return (
      <p>
        Delivery unavailable. <Button type="button" variant="ghost" onClick={refresh}>Retry</Button>
      </p>
    )
  }
  const { counts, provider } = result.value
  if (provider === "local") return <p>Local diagnostics only. Nothing goes to a collector.</p>
  const exported = (counts.logs_exported ?? 0) + (counts.traces_exported ?? 0) + (counts.metrics_exported ?? 0)
  const dropped = (counts.logs_dropped ?? 0) + (counts.traces_dropped ?? 0) + (counts.metrics_dropped ?? 0)
  return (
    <p>
      Since startup, {exported.toLocaleString()} exported and{" "}
      <span className={dropped ? "text-warning-fg" : undefined}>{dropped.toLocaleString()} dropped.</span>
      {dropped > 0 && " Check the connection, permissions and export limit."}
    </p>
  )
}

/** @internal */
export function ServiceLimits({ status, disabled, review }: {
  status: typeof HostProviders.Type
  disabled: boolean
  review: (edit: typeof ConfigurationEdit.Type) => void
}) {
  const { operator } = useScreen()
  const current = status.services ?? serviceDefaults
  const [cache, setCache] = useState(current.cache)
  const [history, setHistory] = useState(String(current.historySize))
  const [exports, setExports] = useState(String(current.exportPerMinute))
  const settings = { cache, historySize: Number(history), exportPerMinute: Number(exports) }
  const edit = { action: "services", revision: status.revision, settings } as const
  const valid = Schema.is(ServiceSettings)(settings) && !!configurationPlan(status, edit)
  return (
    <form
      className="grid gap-3 border-t border-hairline pt-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid && !disabled) review(edit)
      }}
    >
      <h3 className="font-medium text-ink">Cache and telemetry</h3>
      <label className="grid gap-1">
        Read cache
        <NativeSelect
          value={cache}
          disabled={disabled}
          onChange={(event) => {
            setCache(Schema.decodeUnknownSync(ServiceSettings.fields.cache)(event.target.value))
          }}
        >
          <option value="environment">Deployment default</option>
          <option value="disabled">In memory</option>
          <option value="managed">Private Valkey</option>
        </NativeSelect>
      </label>
      <p className="text-xs text-fg-muted">
        {cache === "managed" ?
          "EnvoyOS starts Valkey on a private network with a 128 MB memory limit and generates its password." :
          "A fresh installation caches reads in memory. Switching away from private Valkey discards its cache."}
      </p>
      <div className="grid gap-3 @min-[520px]:grid-cols-2">
        <label className="grid gap-1">
          Local records per signal
          <Input
            type="number"
            required
            min={100}
            max={50000}
            value={history}
            disabled={disabled}
            onChange={(event) => setHistory(event.target.value)}
          />
        </label>
        <label className="grid gap-1">
          Export limit per minute
          <Input
            type="number"
            required
            min={1}
            max={1000000}
            value={exports}
            disabled={disabled}
            onChange={(event) => setExports(event.target.value)}
          />
        </label>
      </div>
      <div className="grid gap-1 text-xs text-fg-muted">
        <p>
          Local history keeps the newest entries until restart. Each process shares its export limit across logs, spans
          and metric points. Excess records are dropped.
        </p>
        {!operator.preview && <ExportStatus />}
      </div>
      <Button className="justify-self-start" type="submit" variant="secondary" disabled={disabled || !valid}>
        Review service settings
      </Button>
    </form>
  )
}
