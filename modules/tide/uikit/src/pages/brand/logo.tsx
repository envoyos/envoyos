import type { ReactNode } from "react"

import { AppIcon, DropMark, Lockup } from "@envoyos/tide-ui/tide/logo"
import { CodeBlock, Note, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Logo",
  group: "Logo",
  order: 1,
  lead:
    "Drop: a single drop with the tide rising inside. One ink, on paper or on ink, never a brand colour, so it sits on any surface."
}

const MARK_SIZES = [16, 20, 24, 32, 48, 64] as const
const ICON_SIZES = [32, 48, 64, 96] as const

// Fixed paper and ink panels, independent of the page theme, so both grounds are always visible.
const PAPER = "rounded-2xl bg-white p-6 text-[#171717] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]"
const INK = "rounded-2xl bg-[#171717] p-6 text-white"

// The kit's Specimen labels use theme text, which can't sit on both fixed grounds; these follow the panel.
function Sized({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex min-h-12 items-center justify-center">{children}</div>
      <span className="font-mono text-[11px] opacity-65">{label}</span>
    </div>
  )
}

function Grounds({ children, className }: { readonly children: ReactNode; readonly className: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className={`${PAPER} ${className}`}>{children}</div>
      <div className={`${INK} ${className}`}>{children}</div>
    </div>
  )
}

export default function LogoPage() {
  return (
    <>
      <Section title="Mark">
        <Grounds className="flex flex-wrap items-end gap-6">
          {MARK_SIZES.map((size) => (
            <Sized key={size} label={`${size}px`}>
              <DropMark size={size} />
            </Sized>
          ))}
        </Grounds>
      </Section>

      <Section title="Lockup">
        <Grounds className="flex flex-col items-start gap-6">
          <Lockup size="lg" />
          <Lockup size="md" />
          <Lockup size="sm" />
        </Grounds>
      </Section>

      <Section title="App icon">
        <div className="flex flex-wrap items-end gap-6 rounded-2xl bg-bg p-6 shadow-hairline">
          {ICON_SIZES.map((size) => (
            <Sized key={`ink-${size}`} label={`ink ${size}`}>
              <AppIcon size={size} tone="ink" />
            </Sized>
          ))}
          {ICON_SIZES.map((size) => (
            <Sized key={`paper-${size}`} label={`paper ${size}`}>
              <AppIcon size={size} tone="paper" />
            </Sized>
          ))}
        </div>
      </Section>

      <Section title="Use">
        <Note tone="do">Ink on paper, paper on ink. Let the mark take the text colour so it follows the theme.</Note>
        <Note tone="dont">No coloured tiles, gradients or recoloured water. Nothing smaller than 16px.</Note>
        <CodeBlock
          code={`import { AppIcon, DropMark, Lockup } from "@envoyos/tide-ui/tide/logo";

<DropMark size={24} label="tide" />
<Lockup size="sm" />
<AppIcon size={64} tone="ink" />`}
        />
      </Section>
    </>
  )
}
