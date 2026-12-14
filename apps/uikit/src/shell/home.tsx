/**
 * UI kit overview and component index.
 * @stability unstable
 * @since 0.0.1
 */
import { platformVersion } from "@envoyos/protocol/Version"
import { Link } from "@tanstack/react-router"

import { buttonVariants } from "@envoyos/ui/button"
import { ImageIcon, LayersIcon, PaletteIcon } from "@envoyos/ui/icons"
import { cn } from "@envoyos/ui/lib/cn"
import { BrandMark } from "@envoyos/ui/logo"

import { PageLink } from "../docs/page-link.tsx"
import { groupsOf, PAGES } from "../registry.ts"

const foundations = PAGES.filter(({ section }) => section !== "components")

function Samples() {
  return (
    <div
      aria-hidden="true"
      className="relative mb-4 flex h-28 w-full max-w-[340px] justify-center overflow-hidden text-start [mask-image:linear-gradient(black_45%,transparent)]"
    >
      {[
        { title: "Colors", Icon: PaletteIcon, position: "-rotate-6 -translate-x-[72%] translate-y-4" },
        { title: "Layers", Icon: LayersIcon, position: "z-10 translate-y-1" },
        { title: "Icons", Icon: ImageIcon, position: "z-20 rotate-6 translate-x-[72%] translate-y-4" }
      ].map(({ title, Icon, position }) => (
        <div
          key={title}
          className={cn(
            "absolute flex h-28 w-[36%] flex-col gap-2 rounded-md border border-hairline bg-bg p-3 text-xs font-medium shadow-raised",
            position
          )}
        >
          <Icon size={14} className="text-icon" />
          {title}
          <div className="h-1 rounded-full bg-border" />
          <div className="h-1 w-2/3 rounded-full bg-border" />
          <div className="h-1 w-4/5 rounded-full bg-border" />
        </div>
      ))}
    </div>
  )
}

/**
 * Overview links stay in the catalog so switching examples preserves the active theme.
 * @category navigation
 * @stability unstable
 * @since 0.0.1
 */
export function Home() {
  return (
    <div className="w-full px-4 pb-16 sm:px-8">
      <nav aria-label="Overview sections" className="flex gap-2 py-3">
        <a href="#overview" className={buttonVariants({ variant: "secondary" })}>Overview</a>
        <a href="#foundations" className={buttonVariants({ variant: "secondary" })}>Foundations</a>
        <a href="#components" className={buttonVariants({ variant: "secondary" })}>Components</a>
      </nav>
      <header id="overview" className="scroll-mt-24 px-2 py-6 sm:px-6">
        <span className="mb-5 grid size-6 place-items-center rounded-md bg-accent-solid text-white">
          <BrandMark size={18} />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">workspace UI</h1>
        <p className="mt-1 text-[13px] text-fg-subtle">Version {platformVersion}</p>
      </header>
      <section className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-3 py-8 text-center">
        <Samples />
        <h2 className="text-[13px] font-medium">Icons and illustrations</h2>
        <p className="mt-0.5 text-[13px] text-fg-subtle">Preview empty states and compare icon sizes.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link
            to="/$section/$slug"
            params={{ section: "foundations", slug: "illustrations" }}
            className={buttonVariants({})}
          >
            <ImageIcon />Illustrations
          </Link>
          <Link
            to="/$section/$slug"
            params={{ section: "foundations", slug: "icons" }}
            className={buttonVariants({ variant: "secondary" })}
          >
            Icons
          </Link>
        </div>
      </section>
      <div className="px-2 sm:px-6">
        {[
          { title: "Foundations", groups: [{ group: "Brand and foundations", pages: foundations }] },
          { title: "Components", groups: groupsOf("components") }
        ].map(({ title, groups }) => (
          <section key={title} id={title.toLowerCase()} className="mt-10 scroll-mt-16">
            <h2 className="mb-4 border-b border-divider pb-3 text-[15px] font-medium">{title}</h2>
            <div className="columns-2 gap-5 sm:columns-3 sm:gap-8">
              {groups.map(({ group, pages }) => (
                <div key={group} className={cn(title === "Components" && "break-inside-avoid pb-7")}>
                  {title === "Components" && <h3 className="mb-2 text-xs font-medium text-fg-subtle">{group}</h3>}
                  <ul>
                    {pages.map((page) => (
                      <li key={page.slug} className="break-inside-avoid">
                        <PageLink
                          page={page}
                          className="flex min-h-7 items-center rounded-md px-2 text-[13px] text-fg transition-colors hover:bg-hover hover:duration-0 focus-ring pointer-coarse:min-h-11"
                        >
                          {page.meta.title}
                        </PageLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
