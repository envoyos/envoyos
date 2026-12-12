import { useMemo } from "react"

import { Link } from "@tanstack/react-router"

import { ArrowUpRightIcon } from "@envoyos/ui/icons"

import { Section } from "../../docs/kit.tsx"
import { findPage, type PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "shadcn equivalents",
  group: "Reference",
  lead: "Each shadcn/ui component and its counterpart here.",
  uses: []
}

interface Equivalent {
  readonly shadcn: string
  readonly slug: string
  readonly note?: string
}

const EQUIVALENTS: ReadonlyArray<Equivalent> = [
  { shadcn: "accordion", slug: "accordion" },
  { shadcn: "alert", slug: "alert" },
  { shadcn: "alert-dialog", slug: "alert-dialog" },
  { shadcn: "aspect-ratio", slug: "aspect-ratio" },
  { shadcn: "avatar", slug: "avatar" },
  { shadcn: "badge", slug: "badge" },
  { shadcn: "breadcrumb", slug: "breadcrumb" },
  { shadcn: "button", slug: "button" },
  { shadcn: "button-group", slug: "button-group" },
  { shadcn: "calendar", slug: "calendar" },
  { shadcn: "card", slug: "card" },
  { shadcn: "carousel", slug: "carousel" },
  { shadcn: "chart", slug: "charts", note: "Donut chart and Meter have their own pages." },
  { shadcn: "checkbox", slug: "checkbox" },
  { shadcn: "collapsible", slug: "collapsible" },
  { shadcn: "combobox", slug: "combobox", note: "Use Autocomplete when any text is allowed." },
  { shadcn: "command", slug: "command" },
  { shadcn: "context-menu", slug: "context-menu" },
  { shadcn: "data-table", slug: "data-table" },
  { shadcn: "date-picker", slug: "date-picker" },
  { shadcn: "dialog", slug: "dialog" },
  { shadcn: "drawer", slug: "drawer", note: "Snap points, any edge, drag to dismiss." },
  { shadcn: "dropdown-menu", slug: "dropdown-menu" },
  { shadcn: "empty", slug: "empty" },
  { shadcn: "field", slug: "field" },
  { shadcn: "form", slug: "form", note: "No form library. Native checks plus your own validate function." },
  { shadcn: "hover-card", slug: "hover-card" },
  { shadcn: "input", slug: "input" },
  { shadcn: "input-group", slug: "input-group", note: "InputGroup is exported from Input." },
  { shadcn: "input-otp", slug: "otp-input" },
  { shadcn: "item", slug: "item" },
  { shadcn: "kbd", slug: "kbd" },
  { shadcn: "label", slug: "label" },
  { shadcn: "menubar", slug: "menubar" },
  { shadcn: "native-select", slug: "native-select" },
  { shadcn: "navigation-menu", slug: "navigation-menu" },
  { shadcn: "pagination", slug: "pagination" },
  { shadcn: "popover", slug: "popover" },
  { shadcn: "progress", slug: "progress" },
  { shadcn: "radio-group", slug: "radio-group" },
  { shadcn: "resizable", slug: "resizable" },
  { shadcn: "scroll-area", slug: "scroll-area" },
  { shadcn: "select", slug: "select", note: "Native select suits phones and simple forms." },
  { shadcn: "separator", slug: "separator" },
  { shadcn: "sheet", slug: "sheet", note: "A thin layer over Drawer with panel defaults." },
  { shadcn: "sidebar", slug: "sidebar" },
  { shadcn: "skeleton", slug: "skeleton" },
  { shadcn: "slider", slug: "slider" },
  { shadcn: "sonner", slug: "toast", note: "Toasts with promise states and swipe to dismiss." },
  { shadcn: "spinner", slug: "spinner" },
  { shadcn: "switch", slug: "switch" },
  { shadcn: "table", slug: "table" },
  { shadcn: "tabs", slug: "tabs", note: "Segmented control is the compact switch." },
  { shadcn: "textarea", slug: "textarea" },
  { shadcn: "toast", slug: "toast", note: "shadcn replaced it with sonner. Both map to Toast." },
  { shadcn: "toggle", slug: "toggle" },
  { shadcn: "toggle-group", slug: "toggle-group" },
  { shadcn: "tooltip", slug: "tooltip" },
  { shadcn: "typography", slug: "typography" }
]

const EXTRAS = [
  "number-input",
  "password-input",
  "autocomplete",
  "segmented-control",
  "timeline",
  "toolbar",
  "meter",
  "donut-chart",
  "text-morph"
] as const

function ComponentLink({ slug }: { readonly slug: string }) {
  const page = findPage("components", slug)
  const params = useMemo(() => ({ section: "components", slug }), [slug])
  if (!page) return <span className="text-fg-subtle">Not yet</span>
  return (
    <Link
      to="/$section/$slug"
      params={params}
      className="group inline-flex items-center gap-1 rounded-[4px] font-medium text-accent-700 focus-ring"
    >
      {page.meta.title}
      <ArrowUpRightIcon
        aria-hidden="true"
        className="size-3.5 opacity-60 transition-[translate,opacity] group-hover:translate-x-px group-hover:-translate-y-px group-hover:opacity-100"
      />
    </Link>
  )
}

export default function EquivalentsPage() {
  return (
    <>
      <Section title="Mapping">
        <div className="overflow-x-auto rounded-xl shadow-hairline">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-bg-2/50 text-[11px] font-semibold tracking-[0.06em] text-fg-subtle uppercase">
                <th scope="col" className="h-10 px-4">shadcn/ui</th>
                <th scope="col" className="h-10 px-4">@envoyos/ui</th>
                <th scope="col" className="h-10 px-4">Note</th>
              </tr>
            </thead>
            <tbody>
              {EQUIVALENTS.map((entry) => (
                <tr key={entry.shadcn} className="border-t border-hairline align-top">
                  <td className="px-4 py-3 font-mono text-[13px] whitespace-nowrap text-fg-muted">{entry.shadcn}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <ComponentLink slug={entry.slug} />
                  </td>
                  <td className="px-4 py-3 text-fg-muted text-pretty">{entry.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Only in this kit">
        <ul className="flex flex-wrap gap-x-5 gap-y-2.5 text-sm">
          {EXTRAS.map((slug) => (
            <li key={slug}>
              <ComponentLink slug={slug} />
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
