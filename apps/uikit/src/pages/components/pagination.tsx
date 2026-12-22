import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Pagination } from "@envoyos/ui/pagination"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { avatar, TEAM } from "../../docs/samples/team.ts"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Pagination",
  group: "Navigation",
  order: 4,
  lead: "Moves between pages of results.",
  uses: ["@ui-sdk/react/pagination", "motion", "torph"]
}

const PROPS = [
  { name: "page / defaultPage", type: "number", description: "The current page, from 1." },
  {
    name: "onPageChange",
    type: "(page, details) => void",
    description: "Runs when a page link or step is pressed."
  },
  { name: "pageCount", type: "number", description: "How many pages. Or pass total and pageSize." },
  {
    name: "siblings",
    type: "number",
    default: "1",
    description: "Pages shown on each side of the current one."
  },
  {
    name: "boundaries",
    type: "number",
    default: "1",
    description: "Pages always shown at each end."
  },
  {
    name: "getHref",
    type: "(page) => string",
    description: "Render real links."
  },
  {
    name: "labels",
    type: "boolean",
    default: "false",
    description: "Show Previous and Next beside the arrows."
  }
] as const

const PAGE_SIZE = 4
const PAGES = Math.ceil(TEAM.length / PAGE_SIZE)

const STATUS_TONE = { online: "live", away: "paused", offline: "neutral" } as const

function Controlled() {
  const [page, setPage] = useState(1)
  const members = TEAM.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  return (
    <div className="flex w-full max-w-[440px] flex-col items-center gap-4">
      <ul className="w-full overflow-hidden rounded-xl bg-bg shadow-card">
        {members.map((member) => (
          <li
            key={member.username}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <Avatar name={member.name} src={avatar(member.username)} size="sm" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{member.name}</span>
              <span className="truncate text-[13px] text-fg-muted">{member.role}</span>
            </span>
            <Badge size="sm" tone={STATUS_TONE[member.status]} className="ms-auto capitalize">
              {member.status}
            </Badge>
          </li>
        ))}
      </ul>
      <Pagination page={page} onPageChange={setPage} pageCount={PAGES} />
      <p className="text-sm text-fg-muted">
        <TextMorph>
          {`Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, TEAM.length)} of ${TEAM.length} members`}
        </TextMorph>
      </p>
    </div>
  )
}

export default function PaginationPage() {
  return (
    <>
      <Section title="Basic">
        <Preview height="sm" code={`<Pagination pageCount={12} defaultPage={4} />`}>
          <Pagination pageCount={12} defaultPage={4} />
        </Preview>
      </Section>

      <Section title="With labels">
        <Preview height="sm" code={`<Pagination pageCount={5} labels />`}>
          <Pagination pageCount={5} labels />
        </Preview>
      </Section>

      <Section title="Edges">
        <Preview height="sm" code={`<Pagination pageCount={240} defaultPage={240} />\n<Pagination pageCount={1} />`}>
          <div className="flex flex-col items-center gap-4">
            <Pagination pageCount={240} defaultPage={240} />
            <Pagination pageCount={1} />
          </div>
        </Preview>
      </Section>

      <Section title="In a centered row">
        <Preview
          height="sm"
          code={`<div className="inline-flex justify-center">\n  <Pagination pageCount={12} defaultPage={6} />\n</div>`}
        >
          <div className="inline-flex justify-center">
            <Pagination pageCount={12} defaultPage={6} />
          </div>
        </Preview>
      </Section>

      <Section title="Controlled">
        <Preview
          height="lg"
          code={`const [page, setPage] = useState(1)\nconst members = TEAM.slice((page - 1) * 4, page * 4)\n<Pagination page={page} onPageChange={setPage} pageCount={Math.ceil(TEAM.length / 4)} />`}
        >
          <Controlled />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
