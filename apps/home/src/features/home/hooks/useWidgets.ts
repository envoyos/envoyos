/**
 * Owner preferences store personal cards and placement separately from the
 * publisher catalog. App widgets are opt-in and personal cards start visible.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"

import { decodeWidgets, type PersonalWidget, type Widget } from "../model/widgets.ts"

/** @internal */
export function useWidgets(items: ReadonlyArray<Widget>) {
  const [enabled, setEnabled] = usePreference("home.widgets.apps", "", "list")
  const [hidden, setHidden] = usePreference("home.widgets.hidden", "", "list")
  const [small, setSmall] = usePreference("home.widgets.small", "", "list")
  const [saved, setOrder] = usePreference("home.widgets.order", "", "list")
  const [content, write] = usePreference("home.widgets.personal", "[]", "json")
  const personal = decodeWidgets(content)
  const order = saved.split(",").filter(Boolean)
  const hiddenIds = new Set(hidden.split(","))
  const chosen = new Set(enabled.split(","))
  const widgets = [...items]

  for (const widget of personal) {
    widgets.push({ id: widget.id, name: widget.name, source: "personal", widget })
  }

  for (const item of items) {
    if (item.source === "app" && !chosen.has(item.id)) hiddenIds.add(item.id)
  }

  const rank = (item: Widget) => order.includes(item.id) ? order.indexOf(item.id) : order.length
  widgets.sort((a, b) => rank(a) - rank(b))

  function move(from: string, to: string) {
    const ids = widgets.map((widget) => widget.id)
    const index = ids.indexOf(to)
    if (index < 0 || from === to || !ids.includes(from)) return

    ids.splice(ids.indexOf(from), 1)
    ids.splice(index, 0, from)
    setOrder(ids.join(","))
  }

  function toggle(value: string, id: string) {
    const ids = new Set(value.split(",").filter(Boolean))
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)

    return [...ids].join(",")
  }

  function save(widget: PersonalWidget) {
    if (personal.some((item) => item.id === widget.id)) {
      write(JSON.stringify(personal.map((item) => item.id === widget.id ? widget : item)))
      return
    }

    write(JSON.stringify([...personal, widget]))
    setOrder([widget.id, ...order].join(","))
  }

  function remove(id: string) {
    write(JSON.stringify(personal.filter((item) => item.id !== id)))
    setOrder(order.filter((key) => key !== id).join(","))
    setSmall(small.split(",").filter((key) => key !== id).join(","))
    setHidden(hidden.split(",").filter((key) => key !== id).join(","))
  }

  return {
    widgets,
    hidden: hiddenIds,
    small: new Set(small.split(",")),
    move,
    save,
    remove,
    resize: (id: string) => setSmall(toggle(small, id)),
    toggle: (item: Widget) => {
      if (item.source === "app") setEnabled(toggle(enabled, item.id))
      else setHidden(toggle(hidden, item.id))
    }
  }
}
