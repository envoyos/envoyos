import * as glyphs from "@envoyos/ui/icons"
import { useRef, useState } from "react"

import { CodeBlock, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Icons",
  group: "Basics",
  order: 5,
  lead: "Drawn on a 20px grid. Select a glyph to see its import and compare sizes."
}

const icons = Object.entries(glyphs).filter((entry): entry is [string, glyphs.SystemIcon] =>
  typeof entry[1] === "function"
).filter(([name]) => !name.endsWith("Icon") || !(name.slice(0, -4) in glyphs))

export default function IconsPage() {
  const [query, setQuery] = useState("")
  const sample = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState("Search")
  const [name, Icon] = icons.find(([key]) => key === selected) ?? icons[0]!
  const matches = icons.filter(([key]) => key.toLowerCase().includes(query.toLowerCase()))

  return (
    <>
      <div
        ref={sample}
        className="scroll-mt-20 flex items-center justify-center gap-10 rounded-xl border border-hairline bg-bg py-8"
      >
        {[16, 20, 24, 32].map((size) => (
          <div key={size} className="grid justify-items-center gap-3">
            <span className="grid h-8 place-items-center">
              <Icon size={size} />
            </span>
            <span className="font-mono text-xs text-fg-subtle">{size}px</span>
          </div>
        ))}
      </div>
      <CodeBlock code={"import { " + name + " } from \"@envoyos/ui/icons\"\n\n<" + name + " size={16} />"} />
      <Section title="Library">
        <input
          type="search"
          aria-label="Search icons"
          className="w-full rounded-md bg-field px-3 py-2 text-sm focus-ring"
          placeholder={"Search " + icons.length + " icons"}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-1">
          {matches.map(([key, Glyph]) => (
            <button
              key={key}
              type="button"
              className="grid min-w-0 justify-items-center gap-3 rounded-md px-1 py-4 hover:bg-hover aria-pressed:bg-field focus-ring"
              aria-pressed={key === name}
              onClick={() => {
                setSelected(key)
                sample.current?.scrollIntoView({ block: "nearest" })
              }}
            >
              <Glyph size={16} />
              <span className="max-w-full truncate text-xs text-fg-muted">{key.replace(/Icon$/, "")}</span>
            </button>
          ))}
        </div>
        {!matches.length && <p role="status">No matching icons</p>}
      </Section>
    </>
  )
}
