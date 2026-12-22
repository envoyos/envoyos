/**
 * Timeline example: every marker tone.
 * @stability unstable
 * @since 0.0.1
 */
import { CheckIcon, CircleAlertIcon, ClockIcon, MessageCircleIcon, PauseIcon } from "@envoyos/ui/icons"
import { Timeline, TimelineConnector, TimelineItem, TimelineMarker, TimelineTitle } from "@envoyos/ui/timeline"

const TONES = [
  { tone: "neutral", title: "Draft saved", Icon: ClockIcon },
  { tone: "accent", title: "Comment added", Icon: MessageCircleIcon },
  { tone: "valid", title: "Deploy succeeded", Icon: CheckIcon },
  { tone: "warning", title: "Sync paused", Icon: PauseIcon },
  { tone: "danger", title: "Payment failed: card declined", Icon: CircleAlertIcon }
] as const

/**
 * Every marker tone.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Tones() {
  return (
    <Timeline aria-label="Tones" className="w-full max-w-[360px]">
      {TONES.map(({ tone, title, Icon }) => (
        <TimelineItem key={tone}>
          <TimelineMarker tone={tone}>
            <Icon aria-hidden="true" strokeWidth={2.4} />
          </TimelineMarker>
          <TimelineConnector />
          <TimelineTitle>{title}</TimelineTitle>
        </TimelineItem>
      ))}
    </Timeline>
  )
}
