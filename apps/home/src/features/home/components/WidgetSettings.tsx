/**
 * Widget gallery and keyboard controls for the desktop's widget rail.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { IconButton } from "@envoyos/ui/icon-button"
import {
  ActivityIcon,
  BarChart3Icon,
  CalendarIcon,
  ChartLineIcon,
  ChevronDownIcon,
  FileTextIcon,
  Link2,
  ListIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon
} from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { useState } from "react"

import { useWidgets } from "../hooks/useWidgets.ts"
import type { Widget } from "../model/widgets.ts"
import { type Draft, templates, WidgetEditor } from "./WidgetEditor.tsx"

const contributionIcons = {
  text: FileTextIcon,
  metric: BarChart3Icon,
  trend: ChartLineIcon,
  shortcuts: Link2,
  list: ListIcon
}

/** @internal */
export function WidgetSettings({ items }: { items: ReadonlyArray<Widget> }) {
  const { widgets, hidden, small, move, toggle, resize, save, remove } = useWidgets(items)
  const [draft, edit] = useState<Draft>()

  return (
    <div className="@container">
      <div className="mt-2 mb-5 grid grid-cols-2 gap-2 @lg:grid-cols-4">
        {Object.entries(templates).map(([kind, template]) => (
          <Button
            variant="unstyled"
            size="custom"
            key={kind}
            type="button"
            className="flex items-center gap-2 rounded-lg border border-hairline p-2.5 text-left text-xs font-medium transition-colors hover:bg-hover active:bg-pressed"
            onClick={() => edit({ kind: kind as Draft["kind"] })}
          >
            <template.icon size={16} className={template.color} />
            {template.name}
            <PlusIcon className="ml-auto text-icon" size={14} />
          </Button>
        ))}
      </div>
      <h3 className="mb-1 font-medium">Desktop widgets</h3>
      <div className="divide-y divide-hairline">
        {widgets.map((item, index) => {
          const { id, name } = item
          const Icon = item.source === "personal"
            ? templates[item.widget.kind].icon
            : item.source === "app"
            ? contributionIcons[item.widget.kind ?? "text"]
            : id === "calendar"
            ? CalendarIcon
            : ActivityIcon

          return (
            <div key={id} className="flex min-h-11 items-center gap-1 py-1">
              <Icon size={15} className="mr-1 shrink-0 text-icon" />
              <span className="mr-auto min-w-0 truncate" title={name}>{name}</span>
              {item.source === "personal" && (
                <IconButton aria-label={"Edit " + name} onClick={() => edit(item.widget)}>
                  <PencilIcon size={15} />
                </IconButton>
              )}
              <IconButton aria-label={(small.has(id) ? "Expand " : "Compact ") + name} onClick={() => resize(id)}>
                {small.has(id) ? <PlusIcon size={15} /> : <MinusIcon size={15} />}
              </IconButton>
              <IconButton
                aria-label={"Move " + name + " up"}
                disabled={index === 0}
                onClick={() => move(id, widgets[index - 1].id)}
              >
                <ChevronDownIcon size={15} className="rotate-180" />
              </IconButton>
              <IconButton
                aria-label={"Move " + name + " down"}
                disabled={index === widgets.length - 1}
                onClick={() => move(id, widgets[index + 1].id)}
              >
                <ChevronDownIcon size={15} />
              </IconButton>
              <Switch
                aria-label={"Show " + name}
                className="ml-2"
                checked={!hidden.has(id)}
                onCheckedChange={() => toggle(item)}
              />
            </div>
          )
        })}
      </div>
      {draft && <WidgetEditor draft={draft} save={save} remove={remove} close={() => edit(undefined)} />}
    </div>
  )
}
