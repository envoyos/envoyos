/**
 * The browsers the owner is signed in with.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { LaptopIcon, SmartphoneIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/displayValue.ts"
import { sessionsAtom } from "../atoms/access.ts"
import { SignOutButton } from "../components/AccessActions.tsx"
import { SessionsSkeleton } from "../components/AccessSkeleton.tsx"
import { type Session, sessionName } from "../model/access.ts"

function SessionRow({ session }: { session: Session }) {
  const format = useFormat()
  const Icon = /iPhone|iPad|Android/.test(session.browser ?? "") ? SmartphoneIcon : LaptopIcon

  return (
    <SettingsRow
      icon={<Icon size={16} />}
      title={sessionName(session)}
      hint={session.current
        ? "Signed in until " + format.date(session.expires)
        : "Last used " + display("lastUse", session.lastUse, format)}
    >
      <SignOutButton session={session} />
    </SettingsRow>
  )
}

/**
 * This device first, then every other browser that is signed in, each with a sign-out button.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SessionsScreen() {
  const { view, href } = useScreen()

  return (
    <QueryState atom={sessionsAtom(view.before)} name="sessions" pending={<SessionsSkeleton />}>
      {(page) => {
        const here = page.items.filter((session) => session.current)
        const others = page.items.filter((session) => !session.current)

        return (
          <PageColumn kind="form" className="grid gap-6 pb-16">
            {here.length > 0 && (
              <SettingsList title="This device">
                {here.map((session) => <SessionRow key={session.id} session={session} />)}
              </SettingsList>
            )}
            {others.length > 0 && (
              <SettingsList title="Other devices">
                {others.map((session) => <SessionRow key={session.id} session={session} />)}
              </SettingsList>
            )}
            {others.length === 0 && (
              <p className="px-1 text-xs text-fg-muted">
                {view.before ? "No more devices are signed in." : "You’re not signed in anywhere else."}
              </p>
            )}
            {page.next && (
              <a className="px-1 text-xs text-fg-muted hover:text-fg" href={href("sessions", "", page.next)}>
                Show more devices
              </a>
            )}
          </PageColumn>
        )
      }}
    </QueryState>
  )
}
