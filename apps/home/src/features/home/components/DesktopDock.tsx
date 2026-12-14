/**
 * Pinned shortcuts and system windows. The taskbar follows the preferred
 * edge on roomy screens and stays within thumb reach on phones.
 * @stability unstable
 * @since 0.0.1
 */
import { Search } from "@envoyos/ui/icons"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"
import { useState } from "react"

import type { App } from "../model/desktop.ts"
import { DesktopIcon } from "./DesktopIcon.tsx"

interface DockProps {
  apps: ReadonlyArray<App>
  show: (id: string) => void
  search: () => void
  active: ReadonlyArray<string>
  autoHide: boolean
  position: "bottom" | "left" | "right"
  reorder: (from: string, to: string) => void
}

/** @internal */
export function DesktopDock({ apps, show, search, active, autoHide, position, reorder }: DockProps) {
  const [target, setTarget] = useState("")
  const side = position !== "bottom"
  const pinned = apps.slice(0, 5)
  const slot =
    "group/slot relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-hover active:bg-pressed focus-visible:bg-hover sm:size-12"
  const artwork =
    "block size-8 transition-transform duration-150 ease-out motion-safe:group-hover/slot:-translate-y-0.5 motion-safe:group-active/slot:scale-90 sm:size-9"
  const dockEdge = position === "left" ?
    "sm:inset-y-0 sm:right-auto sm:flex-col sm:pt-8" :
    position === "right"
    ? "sm:inset-y-0 sm:left-auto sm:flex-col sm:pt-8"
    : ""
  const hide = position === "left"
    ? "sm:pointer-fine:-translate-x-[calc(100%-6px)]"
    : position === "right"
    ? "sm:pointer-fine:translate-x-[calc(100%-6px)]"
    : "sm:pointer-fine:translate-y-[calc(100%-6px)]"
  const tip = position === "left" ? "right" : position === "right" ? "left" : "top"
  const separator = (
    <span
      aria-hidden
      className={"mx-1 hidden h-7 w-px shrink-0 bg-border sm:block " + (side ? "sm:mx-0 sm:my-1 sm:h-px sm:w-7" : "")}
    />
  )

  function control(id: string, name: string, visible = "") {
    return (
      <Tooltip key={id} delay={320}>
        <TooltipTrigger
          aria-label={name}
          className={slot + " " + visible}
          data-window={id}
          onClick={() => id === "search" ? search() : show(id)}
        >
          {id === "search" ? <Search size={23} /> : (
            <span className={artwork}>
              <DesktopIcon id={id} name={name} />
            </span>
          )}
          {active.includes(id) && (
            <span
              className={"absolute size-1 rounded-full bg-accent-solid " +
                (side ? "max-sm:bottom-0 sm:left-px" : "bottom-0")}
              aria-hidden
            />
          )}
        </TooltipTrigger>
        <TooltipContent side={tip}>{name}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div className={"pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center " + dockEdge}>
      <nav
        aria-label="Dock"
        className={"pointer-events-auto flex max-w-full select-none p-2 pb-[max(10px,env(safe-area-inset-bottom))] " +
          (side ? "sm:max-h-full sm:py-0 sm:px-3" : "sm:p-3") + " " + (autoHide
            ? hide +
              " hover:translate-x-0! hover:translate-y-0! focus-within:translate-x-0! focus-within:translate-y-0! motion-safe:transition-transform motion-safe:duration-200"
            : "")}
      >
        <div
          className={"panel-surface flex items-center rounded-2xl bg-panel p-1 text-fg shadow-overlay outline-[0.5px] -outline-offset-[0.5px] outline-border sm:p-1.5 " +
            (side ? "sm:flex-col sm:overflow-y-auto sm:[scrollbar-width:none]" : "")}
        >
          {control("launcher", "Applications")}
          {control("search", "Search", "max-sm:hidden")}
          {pinned.length > 0 && separator}
          {pinned.map(({ id, name, href, src }, i) => {
            const visibility = i === 3 ? "max-[346px]:hidden" : i === 4 ? "max-[390px]:hidden" : ""
            return (
              <Tooltip key={id} delay={320}>
                <TooltipTrigger
                  render={<a href={href} draggable />}
                  aria-label={name}
                  aria-keyshortcuts={side ? "Alt+ArrowUp Alt+ArrowDown" : "Alt+ArrowLeft Alt+ArrowRight"}
                  className={slot + " " + visibility + (target === id ? " bg-selected outline-2 outline-accent" : "")}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("application/x-envoyos-app", id)
                    event.dataTransfer.effectAllowed = "move"
                  }}
                  onDragOver={(event) => {
                    if (!event.dataTransfer.types.includes("application/x-envoyos-app")) return
                    event.preventDefault()
                    event.dataTransfer.dropEffect = "move"
                    setTarget(id)
                  }}
                  onDragLeave={() => setTarget("")}
                  onDragEnd={() => setTarget("")}
                  onDrop={(event) => {
                    const from = event.dataTransfer.getData("application/x-envoyos-app")
                    if (!from) return
                    event.preventDefault()
                    setTarget("")
                    if (from !== id) reorder(from, id)
                  }}
                  onKeyDown={(event) => {
                    if (!event.altKey) return
                    const previous = event.key === (side ? "ArrowUp" : "ArrowLeft")
                    if (!previous && event.key !== (side ? "ArrowDown" : "ArrowRight")) return
                    event.preventDefault()
                    const to = pinned[i + (previous ? -1 : 1)]
                    if (to) reorder(id, to.id)
                  }}
                >
                  <span className={artwork + " pointer-events-none"}>
                    <DesktopIcon id={id} name={name} src={src} />
                  </span>
                </TooltipTrigger>
                <TooltipContent side={tip}>{name}</TooltipContent>
              </Tooltip>
            )
          })}
          {separator}
          {control("calendar", "Calendar", "max-sm:hidden")}
          {control("activity", "Activity")}
          {control("settings", "Settings")}
        </div>
      </nav>
    </div>
  )
}
