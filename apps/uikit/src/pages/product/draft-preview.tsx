import { useState } from "react"

import { DraftPreview, type PreviewImage } from "../../examples/tide/suggestions/draft-preview.tsx"

import { ChoiceBar } from "../../docs/choice-bar.tsx"
import { Note, Preview, Section } from "../../docs/kit.tsx"
import { PERSONAL_REF } from "../../docs/samples/accounts.ts"
import { KINDS, OWNER_VERSIONS, VISUAL_IMAGES } from "../../docs/samples/suggestion-states.ts"
import { LINK_POST } from "../../docs/samples/x.ts"
import { DemoBar } from "../../docs/states.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Draft preview",
  group: "Suggestions",
  order: 7,
  lead:
    "A draft as it will look on X, drawn for its kind. Nothing links out: it previews what the owner posts by hand.",
  uses: []
}

const NO_IMAGES: ReadonlyArray<PreviewImage> = []
const KIND_OPTIONS = KINDS.map(([kind, label]) => [kind, label] as const)
const VERSION_OPTIONS = [["agent", "Agent's only"], ["both", "Yours and the agent's"]] as const
const LENGTH_OPTIONS = [["full", "Full"], ["clamped", "Clamped"]] as const

function Kinds() {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("post")
  const [version, setVersion] = useState<"agent" | "both">("agent")
  const [length, setLength] = useState<"full" | "clamped">("full")
  const entry = KINDS.find(([value]) => value === kind)?.[2]
  if (entry === undefined) return null
  return (
    <div className="flex w-full max-w-[560px] flex-col gap-3">
      <DemoBar>
        <ChoiceBar label="Kind" options={KIND_OPTIONS} value={kind} onChange={setKind} />
      </DemoBar>
      <div className="flex flex-wrap gap-2">
        <ChoiceBar label="Version" options={VERSION_OPTIONS} value={version} onChange={setVersion} />
        <ChoiceBar label="Length" options={LENGTH_OPTIONS} value={length} onChange={setLength} />
      </div>
      <div className="rounded-2xl p-4 shadow-hairline">
        <DraftPreview
          key={`${kind}-${version}`}
          kind={kind}
          account={PERSONAL_REF}
          draft={entry.draft}
          yourDraft={version === "both" ? OWNER_VERSIONS[kind] : null}
          images={kind === "visual" ? VISUAL_IMAGES : NO_IMAGES}
          quoted={kind === "quote" ? LINK_POST : null}
          clamp={length === "clamped"}
        />
      </div>
    </div>
  )
}

export default function DraftPreviewPage() {
  return (
    <Section
      title="Every kind"
      lead="Pick a kind. With the owner's version, a switch moves between it and the agent's."
    >
      <Preview height="xl">
        <Kinds />
      </Preview>
      <Note>
        A post or quote is a post (a quote's post embedded); a thread's posts sit on the rail, folded past two; an
        article has its title and sections; a video idea its hook and numbered beats; a visual its caption, images and
        the brief of what to make; a reply its angle and a ready reply. Clamped is for lists and sheets. The owner's
        version comes first.
      </Note>
    </Section>
  )
}
