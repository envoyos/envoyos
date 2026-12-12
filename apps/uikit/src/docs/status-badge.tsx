import { CheckIcon } from "@envoyos/ui/icons"

/**
 * The toast's filled status badge at 16px: a solid green circle with a white check once `met`, a soft
 * empty circle before.
 */
export function StatusBadge({ met }: { readonly met: boolean }) {
  return met ?
    (
      <span
        aria-hidden="true"
        className="grid size-4 shrink-0 place-items-center rounded-full bg-valid-solid text-white [&_svg]:size-2.5"
      >
        <CheckIcon strokeWidth={3.5} />
      </span>
    ) :
    <span aria-hidden="true" className="size-4 shrink-0 rounded-full bg-field-2" />
}
