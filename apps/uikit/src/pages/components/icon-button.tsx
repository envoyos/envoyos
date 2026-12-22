import { IconButton } from "@envoyos/ui/icon-button"
import { SearchIcon, SettingsIcon, StarIcon } from "@envoyos/ui/icons"
import { ViewIcon } from "@envoyos/ui/view-icon"
import { useState } from "react"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "Icon button",
  group: "Actions",
  lead: "Give an icon a visible hint on hover and keyboard focus."
}
export default function IconButtonsPage() {
  const [favorite, setFavorite] = useState(false)
  const [show, setShow] = useState(false)
  const [filters, setFilters] = useState(false)
  return (
    <>
      <Section title="Toolbar actions">
        <Preview code={"<IconButton aria-label=\"Search\" shortcut=\"F\"><SearchIcon size={15} /></IconButton>"}>
          <IconButton aria-label="Search" shortcut="F" onClick={() => setShow(!show)} aria-pressed={show}>
            <SearchIcon size={15} />
          </IconButton>
          <IconButton
            aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
            aria-pressed={favorite}
            onClick={() => setFavorite(!favorite)}
          >
            <StarIcon size={15} fill={favorite ? "currentColor" : "none"} />
          </IconButton>
          <IconButton aria-label="Settings" disabled>
            <SettingsIcon size={15} />
          </IconButton>
        </Preview>
        <Note tone="do">
          Use IconButton for every icon-only action. It is a 32px Button size="icon" with a tooltip that repeats its
          required aria-label, so it has the kit focus ring and haptics.
        </Note>
      </Section>
      <Section title="Raised">
        <Preview
          code={"<IconButton variant=\"raised\" aria-label=\"Filters\"><ViewIcon name=\"filter\" size={14} /></IconButton>"}
        >
          <IconButton variant="raised" aria-label="Filters" aria-pressed={filters} onClick={() => setFilters(!filters)}>
            <ViewIcon name="filter" size={14} />
          </IconButton>
          <IconButton variant="raised" aria-label="Display options" disabled>
            <ViewIcon name="display" size={14} />
          </IconButton>
        </Preview>
      </Section>
    </>
  )
}
