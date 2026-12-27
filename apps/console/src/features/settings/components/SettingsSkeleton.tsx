/**
 * Pending states of the settings screens. Route `pendingComponent`s are not code-split, so this module draws boxes and
 * imports no screen.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useSearch } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { PageColumn, type PageKind } from "../../../components/PageHeader.tsx"

function Rows({ count, title = true, control = 90 }: { count: number; title?: boolean; control?: number }) {
  return (
    <SettingsList title={title && <SkeletonBox width={110} height={13} />}>
      {Array.from({ length: count }, (_, index) => (
        <SettingsRow
          key={index}
          icon={<SkeletonBox width={16} height={16} radius={5} />}
          title={<SkeletonBox width={120} height={13} />}
          hint={<SkeletonBox width={170} height={11} />}
        >
          <SkeletonBox width={control} height={28} radius={14} />
        </SettingsRow>
      ))}
    </SettingsList>
  )
}

function Page({ label, kind = "form", children }: { label: string; kind?: PageKind; children: ReactNode }) {
  return (
    <PageColumn kind={kind} role="status" aria-label={"Loading " + label} className="grid gap-6 pb-16">
      {children}
    </PageColumn>
  )
}

/**
 * The workspace's domain and its addresses.
 * @internal
 */
export function DomainsSkeleton() {
  return (
    <div role="status" aria-label="Loading domains" className="grid gap-6">
      <Rows count={1} title={false} control={120} />
      <Rows count={5} control={200} />
    </div>
  )
}

/**
 * The provider and limit forms of the Services page.
 * @internal
 */
export function ServiceSettingsSkeleton() {
  return (
    <div role="status" aria-label="Loading service settings">
      <Rows count={3} />
    </div>
  )
}

/**
 * The notifications page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotificationsSkeleton() {
  return (
    <Page label="notifications">
      <Rows count={4} />
      <Rows count={3} control={28} />
      <Rows count={1} />
    </Page>
  )
}

/**
 * The settings page the URL's `area` names.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsSkeleton() {
  const { area } = useSearch({ strict: false })

  if (area === "delivery") return <NotificationsSkeleton />

  return (
    <Page label="settings">
      {area === "domains" ? <DomainsSkeleton /> : (
        <>
          <Rows count={2} title={false} />
          <Rows count={2} />
        </>
      )}
    </Page>
  )
}

/**
 * The shared services page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServicesSkeleton() {
  return (
    <Page label="services" kind="panels">
      <div className="flex items-center justify-between">
        <SkeletonBox width={140} height={16} />
        <SkeletonBox width={110} height={28} />
      </div>
      <div className="grid gap-3 @min-[810px]:grid-cols-2">
        {Array.from({ length: 6 }, (_, index) => <SkeletonBox key={index} width="100%" height={92} radius={12} />)}
      </div>
    </Page>
  )
}

/**
 * The updates page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UpdatesSkeleton() {
  return (
    <Page label="updates">
      <Rows count={2} title={false} />
      <Rows count={3} />
    </Page>
  )
}
