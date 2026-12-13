import { use, useCallback, useEffect, useRef, useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Button } from "@envoyos/ui/button"
import { RefreshCwIcon } from "@envoyos/ui/icons"
import { Skeleton, SkeletonBox, SkeletonProvider, SkeletonSuspense } from "@envoyos/ui/skeleton"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Skeleton",
  group: "Feedback",
  order: 4,
  lead: "Loading placeholders drawn from the real component.",
  uses: ["skullet"]
}

interface Profile {
  readonly name: string
  readonly email: string
  readonly username: string
  readonly projects: number
}

const SAMPLE: Profile = { name: "Sample Person", email: "sample@example.com", username: "sample", projects: 3 }
const REAL: Profile = { name: "Guillermo Rauch", email: "guillermo@example.com", username: "rauchg", projects: 14 }

function PersonCard({ person }: { readonly person: Profile }) {
  return (
    <div className="panel-surface flex w-full max-w-[340px] items-center gap-2 rounded-xl bg-panel p-3 shadow-card">
      <Avatar name={person.name} src={avatar(person.username)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate font-semibold">{person.name}</span>
        <span className="truncate text-sm text-fg-muted">{person.email}</span>
      </div>
      <span className="text-sm text-fg-muted">{person.projects} projects</span>
    </div>
  )
}

const renderPerson = (person: Profile) => <PersonCard person={person} />

function Measured() {
  const [data, setData] = useState<Profile | null>(null)
  const timer = useRef(0)
  const load = useCallback(() => {
    setData(null)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setData(REAL), 1400)
  }, [])
  // The first load starts on mount, so the page opens on the skeleton.
  useEffect(() => {
    timer.current = window.setTimeout(() => setData(REAL), 1400)
    return () => window.clearTimeout(timer.current)
  }, [])
  return (
    <div className="flex w-full min-w-0 max-w-[340px] flex-col items-stretch gap-5 [&>button]:self-center [&>[skullet-reveal]]:min-w-0">
      <Skeleton data={data} sample={SAMPLE} label="Loading person">
        {renderPerson}
      </Skeleton>
      <Button variant="secondary" onClick={load} disabled={data === null}>
        <RefreshCwIcon aria-hidden="true" />
        Reload
      </Button>
    </div>
  )
}

function PendingPerson({ request }: { readonly request: Promise<Profile> }) {
  return renderPerson(use(request))
}

function Suspended() {
  const [request, setRequest] = useState<Promise<Profile>>()
  const reload = () => setRequest(new Promise<Profile>((resolve) => window.setTimeout(() => resolve(REAL), 1400)))
  return (
    <div className="flex w-full min-w-0 max-w-[340px] flex-col gap-5 [&>button]:self-center">
      <SkeletonSuspense skeleton={renderPerson(SAMPLE)} label="Loading profile">
        {request ? <PendingPerson request={request} /> : renderPerson(REAL)}
      </SkeletonSuspense>
      <Button variant="secondary" onClick={reload}>
        <RefreshCwIcon aria-hidden="true" />
        Reload profile
      </Button>
    </div>
  )
}

const BOX_ROWS = [160, 128, 184] as const

const PROPS = [
  { name: "data", type: "T | null | undefined", description: "Skeleton: loading while empty." },
  { name: "sample", type: "T", description: "Skeleton: stand-in data the shape is measured from." },
  {
    name: "children",
    type: "(data: T) => ReactNode",
    description: "Skeleton: renders the real component."
  },
  { name: "loading", type: "boolean", description: "Skeleton: force the skeleton." },
  { name: "label", type: "string", description: "Skeleton: what screen readers hear instead." },
  {
    name: "width / height / radius",
    type: "number | string",
    description: "SkeletonBox: a single bar."
  },
  {
    name: "reveal",
    type: "\"smart\" | \"together\" | \"sequence\" | \"sweep\" | RevealSpec",
    description: "SkeletonProvider: how content replaces bars."
  }
] as const

export default function SkeletonPage() {
  return (
    <SkeletonProvider>
      <Section title="Measured">
        <Preview
          height="lg"
          code={`<Skeleton data={person} sample={SAMPLE}>\n  {(person) => <PersonCard person={person} />}\n</Skeleton>`}
        >
          <Measured />
        </Preview>
      </Section>

      <Section title="Suspense">
        <Preview
          height="lg"
          code={`<SkeletonSuspense skeleton={renderPerson(SAMPLE)} label="Loading profile">\n  <PendingPerson request={request} />\n</SkeletonSuspense>`}
        >
          <Suspended />
        </Preview>
      </Section>

      <Section title="Boxes">
        <Preview code={`<SkeletonBox width={36} height={36} radius="50%" />\n<SkeletonBox width={160} height={14} />`}>
          <ul className="w-full max-w-[400px] overflow-hidden rounded-xl bg-bg shadow-card">
            {BOX_ROWS.map((width) => (
              <li
                key={width}
                className="flex h-16 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <SkeletonBox width={36} height={36} radius="50%" />
                <div className="flex flex-1 flex-col gap-2">
                  <SkeletonBox width={width} height={14} />
                  <SkeletonBox width={96} height={12} />
                </div>
                <SkeletonBox width={56} height={24} radius={12} />
              </li>
            ))}
          </ul>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </SkeletonProvider>
  )
}
