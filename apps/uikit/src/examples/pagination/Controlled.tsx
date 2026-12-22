/**
 * Pagination example: a controlled page that slices a member list.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import { Pagination } from "@envoyos/ui/pagination"
import { toneOf } from "@envoyos/ui/status"
import { TextMorph } from "@envoyos/ui/text-morph"

const MEMBERS = [
  { name: "Ana Silva", username: "ana", role: "Owner", status: "online" },
  { name: "Tomás Reyes", username: "tomas", role: "Engineer", status: "online" },
  { name: "Mira Okafor", username: "mira", role: "Designer", status: "away" },
  { name: "Jonah Pierce", username: "jonah", role: "Product manager", status: "online" },
  { name: "Leila Haddad", username: "leila", role: "Engineer", status: "offline" },
  { name: "Kenji Watanabe", username: "kenji", role: "Data analyst", status: "away" },
  { name: "Priya Nair", username: "priya", role: "Design engineer", status: "online" },
  { name: "Owen Brandt", username: "owen", role: "Support lead", status: "offline" },
  { name: "Sofia Lindqvist", username: "sofia", role: "Engineer", status: "away" }
] as const

const PAGE_SIZE = 3

/**
 * A controlled page that slices a member list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Controlled() {
  const [page, setPage] = useState(1)

  const first = (page - 1) * PAGE_SIZE
  const members = MEMBERS.slice(first, first + PAGE_SIZE)

  return (
    <div className="flex w-full max-w-[440px] flex-col items-center gap-4">
      <ul className="w-full overflow-hidden rounded-xl bg-bg shadow-card">
        {members.map((member) => (
          <li
            key={member.username}
            className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <Avatar name={member.name} size="sm" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{member.name}</span>
              <span className="truncate text-[13px] text-fg-muted">{member.role}</span>
            </span>
            <Badge size="sm" tone={toneOf(member.status)} className="ms-auto capitalize">
              {member.status}
            </Badge>
          </li>
        ))}
      </ul>
      <Pagination page={page} onPageChange={setPage} pageCount={Math.ceil(MEMBERS.length / PAGE_SIZE)} />
      <p className="text-sm text-fg-muted">
        <TextMorph>
          {`Showing ${first + 1}–${first + members.length} of ${MEMBERS.length} members`}
        </TextMorph>
      </p>
    </div>
  )
}
