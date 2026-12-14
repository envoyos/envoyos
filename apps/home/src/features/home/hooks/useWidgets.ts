/**
 * Home and widget settings share the installed widgets and personal order.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"

/** @internal */
export interface Widget {
  readonly id: string
  readonly name: string
  readonly value: string
  readonly href?: string | undefined
}

/** @internal */
export function useWidgets(items: ReadonlyArray<Widget>) {
  const apps = items.filter((item) => item.href)
  const [enabled, setEnabled] = usePreference("home.widgets.apps", "", "list")
  const [hidden, setHidden] = usePreference("home.widgets.hidden", "", "list")
  const [small, setSmall] = usePreference("home.widgets.small", "", "list")
  const [saved, setOrder] = usePreference("home.widgets.order", "", "list")
  const order = saved.split(",")

  const hiddenIds = new Set(hidden.split(","))
  const chosen = new Set(enabled.split(","))
  for (const item of apps) {
    if (!chosen.has(item.id)) hiddenIds.add(item.id)
  }

  const counters = items.filter((item) => !item.href)
  const widgets: Array<Widget> = [{ id: "calendar", name: "Calendar", value: "" }]

  if (counters.length) widgets.push({ id: "activity", name: "Activity", value: "" })
  widgets.push(...apps)

  const rank = (item: Widget) => order.includes(item.id) ? order.indexOf(item.id) : order.length
  widgets.sort((a, b) => rank(a) - rank(b))

  function move(from: string, to: string) {
    const index = widgets.findIndex((widget) => widget.id === to)
    if (index < 0 || from === to || !widgets.some((widget) => widget.id === from)) return

    const ids = widgets.map((widget) => widget.id).filter((id) => id !== from)
    ids.splice(index, 0, from)
    setOrder(ids.join(","))
  }

  function toggle(value: string, id: string) {
    const ids = new Set(value.split(",").filter(Boolean))
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)

    return [...ids].join(",")
  }

  return {
    widgets,
    counters,
    hidden: hiddenIds,
    small: new Set(small.split(",")),
    move,
    resize: (id: string) => setSmall(toggle(small, id)),
    toggle: (id: string) => {
      if (apps.some((item) => item.id === id)) setEnabled(toggle(enabled, id))
      else setHidden(toggle(hidden, id))
    }
  }
}
