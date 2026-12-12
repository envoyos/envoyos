/**
 * Compare original marks at interface and display sizes.
 * @stability unstable
 * @since 0.0.1
 */
import { Download } from "@envoyos/ui/icons"
import { BrandMark, Lockup, marks } from "@envoyos/ui/logo"
import { useState } from "react"

import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Logo",
  group: "Logo",
  order: 1,
  lead: "Choose a mark to compare it on light and dark surfaces."
}

const options = Object.keys(marks) as Array<keyof typeof marks>

export default function LogoPage() {
  const [variant, select] = useState<keyof typeof marks>("Relay")
  const svg =
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><path fill-rule=\"evenodd\" fill=\"currentColor\" d=\"" +
    marks[variant] + "\"/></svg>"

  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {options.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={name === variant}
            onClick={() => select(name)}
            className="group grid justify-items-center gap-3 rounded-xl border border-hairline bg-bg px-1 py-4 transition-colors hover:duration-0 hover:bg-field aria-pressed:border-accent aria-pressed:bg-accent-50 focus-ring"
          >
            <BrandMark variant={name} size={36} />
            <span className="flex items-center gap-1.5 text-xs">
              <span className="size-3 rounded-full border border-border-strong group-aria-pressed:border-4 group-aria-pressed:border-accent" />
              {name}
            </span>
          </button>
        ))}
      </div>
      <div className="grid overflow-hidden rounded-xl border border-hairline sm:grid-cols-2">
        {["bg-[#f7f8f8] text-[#101113]", "bg-[#101113] text-[#f7f8f8]"].map((theme) => (
          <div key={theme} className={"grid justify-items-center gap-7 py-8 " + theme}>
            <Lockup size="lg" variant={variant} />
            <div className="flex items-center gap-4">
              {[16, 20, 24, 32, 48].map((size) => <BrandMark variant={variant} size={size} key={size} />)}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Lockup size="sm" variant={variant} />
        <a
          download={"envoyos-" + variant.toLowerCase() + ".svg"}
          href={"data:image/svg+xml," + encodeURIComponent(svg)}
          className="inline-flex items-center gap-2 rounded-md bg-panel px-3 py-2 text-sm font-medium shadow-control hover:bg-control-hover focus-ring"
        >
          <Download size={15} /> Download {variant} SVG
        </a>
      </div>
    </div>
  )
}
