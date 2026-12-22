/**
 * The Spacing and sizing page of the UI kit catalog. A 4px grid, and one height scale every control reads: 24, 32 and
 * 40px, growing to 44px on touch screens.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { NativeSelect, NativeSelectOption } from "@envoyos/ui/native-select"
import { NumberInput } from "@envoyos/ui/number-input"
import { PasswordInput } from "@envoyos/ui/password-input"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Select, SelectTrigger } from "@envoyos/ui/select"
import { Toggle } from "@envoyos/ui/toggle"
import { type ReactNode, useLayoutEffect, useRef, useState } from "react"

import { Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Spacing and sizing",
  group: "Basics",
  order: 4,
  lead: "A 4px grid, and one height scale every control reads: 24, 32 and 40px, growing to 44px on touch screens."
}

const STEPS = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 96] as const
const WIDTHS = [
  "w-1",
  "w-2",
  "w-3",
  "w-4",
  "w-5",
  "w-6",
  "w-8",
  "w-10",
  "w-12",
  "w-16",
  "w-24"
] as const

const TOKENS = [
  { name: "xs", use: "Button only: inline actions in dense rows" },
  { name: "sm", use: "Dense toolbars and table cells; the WCAG 2.5.8 floor" },
  { name: "md", use: "The default for every control and icon button" },
  { name: "lg", use: "Roomy forms and a lone submit" },
  { name: "touch", use: "md and lg on touch screens" }
] as const

const FIXED = [
  { name: "Row", value: "56px", use: "Grouped list rows" },
  { name: "Menu item", value: "32px", use: "Dropdown and context menu items, 44px on touch screens" },
  { name: "Tray", value: "400px", use: "Dialog width; 24px side padding" },
  { name: "Content", value: "472px", use: "App column" },
  { name: "Sidebar", value: "260–272px", use: "Docs and settings navigation" }
] as const

const SIZES = ["sm", "md", "lg"] as const
type Size = typeof SIZES[number]

const CONTROLS: ReadonlyArray<readonly [string, (size: Size) => ReactNode]> = [
  ["Button", (size) => <Button size={size}>Save</Button>],
  ["Input", (size) => <Input size={size} aria-label={"Input " + size} placeholder="Name" />],
  ["Select", (size) => (
    <Select>
      <SelectTrigger size={size} aria-label={"Select " + size} placeholder="Region" />
    </Select>
  )],
  ["SegmentedControl", (size) => (
    <SegmentedControl size={size} defaultValue="day" aria-label={"Range " + size}>
      <SegmentedControlItem value="day">Day</SegmentedControlItem>
      <SegmentedControlItem value="week">Week</SegmentedControlItem>
    </SegmentedControl>
  )],
  ["Toggle", (size) => <Toggle size={size} aria-label={"Bold " + size}>B</Toggle>],
  ["NativeSelect", (size) => (
    <NativeSelect size={size} aria-label={"Region " + size}>
      <NativeSelectOption value="eu">Europe</NativeSelectOption>
    </NativeSelect>
  )],
  ["NumberInput", (size) => <NumberInput size={size} aria-label={"Seats " + size} defaultValue={4} />],
  ["PasswordInput", (size) => <PasswordInput size={size} aria-label={"Password " + size} />]
]

// Reads the token from the page, so the table shows what an app's overrides actually set.
function TokenValue({ name }: { readonly name: string }) {
  const [value, setValue] = useState("")
  useLayoutEffect(() => {
    setValue(getComputedStyle(document.documentElement).getPropertyValue("--control-" + name).trim())
  }, [name])

  return <>{value}</>
}

// The control's rendered height, measured after layout.
function Measured({ children }: { readonly children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null)
  const [height, setHeight] = useState<number>()
  useLayoutEffect(() => {
    const control = box.current?.firstElementChild
    if (!control) return
    const observer = new ResizeObserver(() => setHeight(control.getBoundingClientRect().height))
    observer.observe(control)

    return () => observer.disconnect()
  }, [])

  return (
    <div className="flex flex-col items-start gap-1.5">
      <span ref={box} className="flex w-40">{children}</span>
      <span className="font-mono text-[12px] text-fg-subtle">{height === undefined ? "" : height + "px"}</span>
    </div>
  )
}

/**
 * Renders the Spacing and sizing page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function SpacingPage() {
  return (
    <>
      <Section title="Scale">
        <div className="flex flex-col gap-2 rounded-2xl bg-bg p-6 shadow-hairline">
          {STEPS.map((step, index) => (
            <div key={step} className="flex items-center gap-4">
              <span className="w-10 font-mono text-[12px] text-fg-subtle">{step}</span>
              <span className={`h-3 rounded-full bg-accent ${WIDTHS[index] ?? ""}`} />
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Control heights"
        lead="Read from the --control-* variables on this page. An app sets its own density by redefining them."
      >
        <div className="overflow-hidden rounded-xl shadow-hairline">
          {TOKENS.map((token) => (
            <div
              key={token.name}
              className="flex h-14 items-center gap-4 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
            >
              <span className="w-40 font-mono text-[13px]">--control-{token.name}</span>
              <span className="w-16 font-mono text-[13px] text-accent-700">
                <TokenValue name={token.name} />
              </span>
              <span className="text-[15px] text-fg-muted">{token.use}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Every control at each size"
        lead="Measured as rendered, so the numbers cannot drift from the code."
      >
        <div className="flex flex-col gap-6 overflow-x-auto rounded-2xl bg-bg p-6 shadow-hairline">
          {CONTROLS.map(([name, render]) => (
            <div key={name} className="flex items-start gap-6">
              <span className="w-36 shrink-0 pt-1.5 font-medium">{name}</span>
              {SIZES.map((size) => <Measured key={size}>{render(size)}</Measured>)}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Fixed sizes">
        <div className="overflow-hidden rounded-xl shadow-hairline">
          {FIXED.map((size) => (
            <div
              key={size.name}
              className="flex h-14 items-center gap-4 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
            >
              <span className="w-28 font-medium">{size.name}</span>
              <span className="w-24 font-mono text-[13px] text-accent-700">{size.value}</span>
              <span className="text-[15px] text-fg-muted">{size.use}</span>
            </div>
          ))}
        </div>
      </Section>
    </>
  )
}
