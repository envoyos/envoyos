/**
 * How full the server is: processor, memory, disk and database connections.
 * @stability unstable
 * @since 0.0.1
 */
import type { DiagnosticsHost } from "@envoyos/protocol/DiagnosticsHost"
import { Alert } from "@envoyos/ui/alert"
import { useFormat } from "@envoyos/ui/format-provider"
import { Meter } from "@envoyos/ui/meter"

import { whenPhrase } from "../../../lib/whenPhrase.ts"

const mebibyte = 1024 ** 2

/**
 * One meter per resource the whole server shares, and the problems the server still has.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServerCapacity({ diagnostics }: { diagnostics: typeof DiagnosticsHost.Type }) {
  const format = useFormat()
  const { capacity, connections, incidents } = diagnostics
  const size = (mebibytes: number) => format.bytes(mebibytes * mebibyte)
  const memory = capacity.memoryMiB - capacity.availableMiB
  const disk = capacity.diskMiB - capacity.freeDiskMiB
  const usable = connections.maximum - connections.reserved

  const meters = [
    {
      label: "CPU",
      value: capacity.load,
      max: capacity.cores,
      reading: format.number(capacity.load) + " of " + capacity.cores + " cores"
    },
    {
      label: "Memory",
      value: memory,
      max: capacity.memoryMiB,
      reading: size(memory) + " of " + size(capacity.memoryMiB)
    },
    { label: "Disk", value: disk, max: capacity.diskMiB, reading: size(disk) + " of " + size(capacity.diskMiB) },
    {
      label: "Database connections",
      value: connections.sessions,
      max: usable,
      reading: connections.sessions + " of " + usable
    }
  ]

  return (
    <>
      {incidents.filter(({ resolved }) => resolved === null).map((incident) => (
        <Alert
          key={incident.key + incident.started}
          announce
          tone="warning"
          title={incident.summary}
        >
          Since {whenPhrase(incident.started, format)}
        </Alert>
      ))}
      <section
        aria-label="Server capacity"
        className="grid min-w-0 gap-x-10 gap-y-5 rounded-xl border border-hairline bg-panel/40 p-4 @min-[560px]:grid-cols-2"
      >
        {meters.map(({ label, value, max, reading }) => (
          <div key={label} className="grid gap-2">
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="font-medium">{label}</span>
              <span className="text-xs text-fg-muted tabular-nums">{reading}</span>
            </div>
            <Meter
              aria-label={label}
              showValue={false}
              value={Math.min(value, max)}
              max={max}
              aria-valuetext={reading}
            />
          </div>
        ))}
      </section>
    </>
  )
}
