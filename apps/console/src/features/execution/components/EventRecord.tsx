/**
 * What an event's page says: the facts first, who received it, the rest folded.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

import { Detail, Details, Fact, Facts } from "../../../components/Facts.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { Event } from "../model/event.ts"

/**
 * The event's app, time and the kind of thing it is about.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventFacts({ row: event }: { row: Event }) {
  const format = useFormat()

  return (
    <Facts>
      <Fact label="Application">
        <AppLink app={event.app} />
      </Fact>
      <Fact label="Happened">
        <time title={format.dateTime(event.occurred, { seconds: true })}>
          {display("occurred", event.occurred, format)}
        </time>
      </Fact>
      {typeof event.resource === "string" && <Fact label="About">{humanize(event.resource)}</Fact>}
    </Facts>
  )
}

/**
 * Who received the event, one row per subscriber, with the error of a delivery that failed.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventDeliveries({ entries }: { entries: ReadonlyArray<DisplayRecord> }) {
  return (
    <SettingsList title="Sent to" level={3}>
      {entries.map((entry, index) => (
        <SettingsRow
          key={index}
          title={humanize(typeof entry.subscriber === "string" ? entry.subscriber : title(entry))}
          hint={typeof entry.error === "string" ? entry.error : undefined}
        >
          <StatusValue name={entry.state === "completed" ? "Delivered" : String(entry.state ?? "")} />
        </SettingsRow>
      ))}
    </SettingsList>
  )
}

/**
 * The event's IDs, version and the events around it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventDetails({ row: event, trace }: { row: Event; trace: string }) {
  const { href } = useScreen()

  return (
    <Details>
      <Detail label="Event ID">
        <Identifier value={event.id} />
      </Detail>
      <Detail label="Event name">
        {event.name}
        {typeof event.version === "number" && " version " + event.version}
      </Detail>
      {typeof event.resourceId === "string" && (
        <Detail label="Item ID">
          <Identifier value={event.resourceId} />
        </Detail>
      )}
      {typeof event.causation === "string" && (
        <Detail label="Caused by">
          <Identifier value={event.causation} />
        </Detail>
      )}
      {trace && (
        <Detail label="Trace ID">
          <Identifier value={trace} href={href("traces", trace)} />
        </Detail>
      )}
    </Details>
  )
}
