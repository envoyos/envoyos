import { cn } from "@envoyos/ui/lib/cn"

/** A run of words the draft and the post share, or that only one of them has. */
export interface DiffPart {
  readonly kind: "same" | "removed" | "added"
  readonly text: string
}

function Side({
  title,
  parts,
  hide
}: {
  readonly title: string
  readonly parts: ReadonlyArray<DiffPart>
  readonly hide: DiffPart["kind"]
}) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2 rounded-[10px] bg-bg-2 p-4 dark:bg-bg-3">
      <h3 className="text-[12px] leading-4 font-semibold tracking-[0.06em] text-fg-subtle uppercase">{title}</h3>
      <p className="text-[15px] leading-[22px] whitespace-pre-wrap text-fg text-pretty">
        {parts.map((part, index) => {
          if (part.kind === hide) return null
          const key = `${index}-${part.kind}`
          if (part.kind === "removed") {
            return (
              <del key={key} className="rounded-[3px] bg-danger-tint px-0.5 text-danger-fg decoration-1">
                {part.text}
              </del>
            )
          }
          if (part.kind === "added") {
            return (
              <ins key={key} className="rounded-[3px] bg-valid-tint px-0.5 text-valid-fg no-underline">
                <span className="underline decoration-1 underline-offset-2">{part.text}</span>
              </ins>
            )
          }
          return <span key={key}>{part.text}</span>
        })}
      </p>
    </section>
  )
}

/**
 * The draft beside what was posted: words cut from the draft struck through on its side, words the post added
 * underlined on the other, each in its own tint, so the change reads without colour too. Stacks on a phone.
 */
export function DraftDiff(
  { parts, className }: { readonly parts: ReadonlyArray<DiffPart>; readonly className?: string }
) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2", className)}>
      <Side title="Draft" parts={parts} hide="added" />
      <Side title="Posted" parts={parts} hide="removed" />
    </div>
  )
}
