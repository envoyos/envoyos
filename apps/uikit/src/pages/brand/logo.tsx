/**
 * The Logo page of the UI kit catalog. The workspace mark on light and dark surfaces.
 * @stability unstable
 * @since 0.0.1
 */
/**
 * Preview and download the workspace mark.
 * @stability unstable
 * @since 0.0.1
 */
import { Download } from "@envoyos/ui/icons"
import { BrandMark, Lockup } from "@envoyos/ui/logo"
import { useRef } from "react"

import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Logo",
  group: "Logo",
  order: 1,
  lead: "The workspace mark on light and dark surfaces."
}

/**
 * Renders the Logo page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function LogoPage() {
  const artwork = useRef<SVGSVGElement>(null)

  return (
    <div className="grid gap-6">
      <div className="grid place-items-center rounded-xl border border-hairline bg-panel py-10">
        <BrandMark ref={artwork} size={160} label="workspace mark" />
      </div>
      <div className="grid overflow-hidden rounded-xl border border-hairline sm:grid-cols-2">
        {["bg-[#f7f8f8] text-[#101113]", "bg-[#101113] text-[#f7f8f8]"].map((theme) => (
          <div key={theme} className={"grid justify-items-center gap-7 py-8 " + theme}>
            <Lockup size="lg" />
            <div className="flex items-center gap-4">
              {[16, 20, 24, 32, 48].map((size) => <BrandMark size={size} key={size} />)}
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Lockup size="sm" />
        <a
          download="mark.svg"
          href="#"
          onClick={(event) => {
            const logo = artwork.current?.cloneNode(true)
            if (!(logo instanceof SVGSVGElement)) return

            logo.removeAttribute("class")
            logo.setAttribute("width", "512")
            logo.setAttribute("height", "512")

            event.currentTarget.href = "data:image/svg+xml," +
              encodeURIComponent(new XMLSerializer().serializeToString(logo))
          }}
          className="inline-flex items-center gap-2 rounded-md bg-panel px-3 py-2 text-sm font-medium shadow-control hover:bg-control-hover focus-ring"
        >
          <Download size={15} aria-hidden="true" /> Download SVG
        </a>
      </div>
    </div>
  )
}
