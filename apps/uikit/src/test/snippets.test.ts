/// <reference types="node" />
import { globSync, readFileSync } from "node:fs"

import { assert, it } from "@effect/vitest"
import { parseSync } from "vite"

const root = new URL("../", import.meta.url)

// Pages still waiting to move their snippets into example modules. The last migration commit deletes this list.
const PENDING = new Set<string>([
  "pages/components/access-panel.tsx",
  "pages/components/accordion.tsx",
  "pages/components/alert-dialog.tsx",
  "pages/components/alert.tsx",
  "pages/components/aspect-ratio.tsx",
  "pages/components/autocomplete.tsx",
  "pages/components/avatar.tsx",
  "pages/components/badge.tsx",
  "pages/components/breadcrumb.tsx",
  "pages/components/button-group.tsx",
  "pages/components/button.tsx",
  "pages/components/calendar.tsx",
  "pages/components/card.tsx",
  "pages/components/carousel.tsx",
  "pages/components/charts.tsx",
  "pages/components/checkbox.tsx",
  "pages/components/collapsible.tsx",
  "pages/components/combobox.tsx",
  "pages/components/command.tsx",
  "pages/components/context-menu.tsx",
  "pages/components/data-table.tsx",
  "pages/components/date-picker.tsx",
  "pages/components/dialog.tsx",
  "pages/components/donut-chart.tsx",
  "pages/components/drawer.tsx",
  "pages/components/dropdown-menu.tsx",
  "pages/components/empty.tsx",
  "pages/components/field.tsx",
  "pages/components/filters.tsx",
  "pages/components/form.tsx",
  "pages/components/hover-card.tsx",
  "pages/components/icon-button.tsx",
  "pages/components/input-group.tsx",
  "pages/components/input.tsx",
  "pages/components/item.tsx",
  "pages/components/kbd.tsx",
  "pages/components/label.tsx",
  "pages/components/launcher.tsx",
  "pages/components/marks.tsx",
  "pages/components/menubar.tsx",
  "pages/components/meter.tsx",
  "pages/components/native-select.tsx",
  "pages/components/navigation-menu.tsx",
  "pages/components/number-input.tsx",
  "pages/components/otp-input.tsx",
  "pages/components/pagination.tsx",
  "pages/components/password-input.tsx",
  "pages/components/popover.tsx",
  "pages/components/progress.tsx",
  "pages/components/radio-group.tsx",
  "pages/components/reorder-list.tsx",
  "pages/components/resizable.tsx",
  "pages/components/scroll-area.tsx",
  "pages/components/segmented-control.tsx",
  "pages/components/select.tsx",
  "pages/components/separator.tsx",
  "pages/components/sheet.tsx",
  "pages/components/sidebar.tsx",
  "pages/components/skeleton.tsx",
  "pages/components/slider.tsx",
  "pages/components/sort-menu.tsx",
  "pages/components/sparkline.tsx",
  "pages/components/spinner.tsx",
  "pages/components/status.tsx",
  "pages/components/switch.tsx",
  "pages/components/table.tsx",
  "pages/components/tabs.tsx",
  "pages/components/text-morph.tsx",
  "pages/components/textarea.tsx",
  "pages/components/time-picker.tsx",
  "pages/components/timeline.tsx",
  "pages/components/toast.tsx",
  "pages/components/toggle-group.tsx",
  "pages/components/toggle.tsx",
  "pages/components/toolbar.tsx",
  "pages/foundations/easing.tsx",
  "pages/foundations/haptics.tsx",
  "pages/foundations/icons.tsx",
  "pages/foundations/radius.tsx",
  "pages/foundations/typography.tsx"
])

interface Node {
  readonly type: string
  readonly start: number
  readonly [key: string]: unknown
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string"

const isLiteral = (node: Node | undefined) =>
  node?.type === "Literal" || node?.type === "StringLiteral" || node?.type === "TemplateLiteral"

// A `code` attribute that holds a literal is a hand-typed snippet; one that holds an identifier is an example's source.
function literalSnippets(file: string, source: string): Array<string> {
  const found: Array<string> = []

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (!isNode(value)) return

    if (value.type === "JSXAttribute" && isNode(value.name) && value.name.name === "code") {
      const literal = isNode(value.value) && value.value.type === "JSXExpressionContainer"
        ? isLiteral(value.value.expression as Node)
        : isLiteral(value.value as Node)
      if (literal) found.push(file + ":" + (source.slice(0, value.start).split("\n").length))
    }

    for (const child of Object.values(value)) visit(child)
  }

  visit(parseSync(file, source).program)
  return found
}

it("every preview snippet comes from an example module", () => {
  const pages = globSync("pages/*/*.tsx", { cwd: root }).toSorted()
  const snippets = pages
    .filter((page) => !PENDING.has(page))
    .flatMap((page) => literalSnippets(page, readFileSync(new URL(page, root), "utf8")))

  assert.deepStrictEqual(snippets, [])
})
