/**
 * Toggle example: a like button with a count, and star toggles on a project list.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { HeartIcon, StarIcon } from "@envoyos/ui/icons"
import { Toggle, ToggleIcon } from "@envoyos/ui/toggle"

const PROJECTS = [
  { id: "prj_1", name: "Website", description: "Marketing site and docs", starred: true },
  { id: "prj_2", name: "Mobile app", description: "iOS and Android", starred: false },
  { id: "prj_3", name: "Design system", description: "Tokens and components", starred: false }
] as const

/**
 * A like button with a count, and star toggles on a project list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Fill() {
  const [liked, setLiked] = useState(false)

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <Toggle variant="fill" tone="danger" pressed={liked} onPressedChange={setLiked}>
        <ToggleIcon>
          <HeartIcon aria-hidden="true" />
        </ToggleIcon>
        <span className="sr-only">Like</span>
        <span className="tabular">{liked ? 25 : 24}</span>
      </Toggle>
      <ul className="w-full max-w-[360px] overflow-hidden rounded-xl shadow-hairline">
        {PROJECTS.map((project) => (
          <li
            key={project.id}
            className="flex h-14 items-center gap-3 ps-4 pe-2 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">{project.name}</span>
              <span className="truncate text-[13px] text-fg-muted">{project.description}</span>
            </span>
            <Toggle
              variant="fill"
              tone="warning"
              size="sm"
              defaultPressed={project.starred}
              aria-label={`Star ${project.name}`}
            >
              <ToggleIcon>
                <StarIcon aria-hidden="true" />
              </ToggleIcon>
            </Toggle>
          </li>
        ))}
      </ul>
    </div>
  )
}
