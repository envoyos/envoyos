/**
 * Button group example: a split button that merges a pull request the way the reader picks.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Button } from "@envoyos/ui/button"
import { ButtonGroup } from "@envoyos/ui/button-group"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { ChevronDownIcon, CombineIcon, GitCommitVerticalIcon, GitMergeIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const METHODS = {
  merge: {
    label: "Merge",
    icon: <GitMergeIcon aria-hidden="true" />,
    description: "Keeps every commit",
    done: "Merged 4 commits into main"
  },
  squash: {
    label: "Squash and merge",
    icon: <CombineIcon aria-hidden="true" />,
    description: "One commit on main",
    done: "Squashed 4 commits into one on main"
  },
  rebase: {
    label: "Rebase and merge",
    icon: <GitCommitVerticalIcon aria-hidden="true" />,
    description: "Linear history",
    done: "Rebased 4 commits onto main"
  }
} as const

type Method = keyof typeof METHODS

const ORDER = ["merge", "squash", "rebase"] as const

const isMethod = (value: string | null): value is Method => value !== null && value in METHODS

/**
 * A split button that merges a pull request the way the reader picks.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SplitButton() {
  const [method, setMethod] = useState<Method>("squash")

  const chooseMethod = (value: string | null) => {
    if (isMethod(value)) setMethod(value)
  }

  // A press that returns a Promise keeps the button pending until it settles.
  const merge = () =>
    new Promise((resolve) => setTimeout(resolve, 1200)).then(() => {
      toast.success("Pull request #482 merged", { description: METHODS[method].done })
    })

  return (
    <ButtonGroup aria-label="Merge pull request">
      <Button onClick={merge} pendingAnnouncement="Merging">
        {METHODS[method].icon}
        {METHODS[method].label}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger variant="primary" size="icon" aria-label="Choose how to merge">
          <ChevronDownIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[264px]">
          <DropdownMenuRadioGroup value={method} onValueChange={chooseMethod}>
            <DropdownMenuLabel>Merge method</DropdownMenuLabel>
            {ORDER.map((value) => (
              <DropdownMenuRadioItem
                key={value}
                value={value}
                label={METHODS[value].label}
                icon={METHODS[value].icon}
                closeOnSelect
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  {METHODS[value].label}
                  <span className="text-[13px] font-normal text-fg-muted">{METHODS[value].description}</span>
                </span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  )
}
