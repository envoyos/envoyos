/**
 * Where alerts go, what goes where and when it stays quiet.
 * @stability unstable
 * @since 0.0.1
 */
import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { channelsAtom } from "../atoms/channels.ts"
import { preferencesAtom } from "../atoms/delivery.ts"
import { DeliveryChannels } from "../components/DeliveryChannels.tsx"
import { DeliveryRules } from "../components/DeliveryRules.tsx"
import { QuietHours } from "../components/QuietHours.tsx"
import { NotificationsSkeleton } from "../components/SettingsSkeleton.tsx"
import { verifiedKinds } from "../model/channel.ts"

/**
 * The delivery channels, the delivery rules and the quiet hours on one page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotificationsScreen() {
  return (
    <QueryState atom={channelsAtom} name="notification channels" pending={<NotificationsSkeleton />}>
      {(channels) => (
        <QueryState atom={preferencesAtom} name="notification rules" pending={<NotificationsSkeleton />}>
          {(rules) => (
            <PageColumn kind="form" className="grid gap-6 pb-16">
              <DeliveryChannels channels={channels} />
              <DeliveryRules rules={rules} verified={verifiedKinds(channels)} />
              <QuietHours defaults={rules.find((rule) => rule.app === "*" && rule.category === "*")} />
            </PageColumn>
          )}
        </QueryState>
      )}
    </QueryState>
  )
}
