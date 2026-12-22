/**
 * Class names shared by the list popups and field shells of Select, Combobox, Autocomplete and Date Picker.
 * @stability unstable
 * @since 0.0.1
 */
import { cva } from "class-variance-authority"

import { menuLabel, menuSeparator, menuSurface, sheetPresentation } from "./overlays-styles.ts"

/**
 * Shared by Select, Combobox, Autocomplete and Date Picker so every list popup reads like a menu: the
 * same in-theme surface and 100ms pop. It is exactly as wide as its field (long options truncate),
 * never wider than the room beside it; pass a `w-*` class for a wider list.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listPopup = [
  menuSurface,
  // Tailwind inlines theme shadows into `shadow-*`, which drops their `.dark` values; read the token at runtime.
  "shadow-(--shadow-popover)",
  "w-(--anchor-width) max-w-(--available-width) max-h-[min(var(--available-height),360px)] overflow-y-auto overscroll-contain scroll-py-1.5",
  "data-[presentation=sheet]:max-h-[85dvh] data-[presentation=sheet]:p-2",
  sheetPresentation
].join(" ")

/**
 * One selectable row in a list popup.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listItem = [
  "relative flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] leading-5 font-[450] tracking-normal outline-none select-none pointer-coarse:min-h-11",
  "data-selected:bg-hover data-highlighted:bg-hover",
  "data-disabled:opacity-40 [&_svg]:shrink-0"
].join(" ")

/**
 * The check on a selected row: a plain check, like a menu's radio item.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listCheck =
  "grid size-4 shrink-0 scale-75 place-items-center text-fg opacity-0 transition-[opacity,scale] duration-200 ease-swift data-selected:scale-100 data-selected:opacity-100 motion-reduce:transition-none"

/**
 * The icon slot before an item's text.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listItemIcon = "grid size-5 shrink-0 place-items-center text-icon-strong [&_svg]:size-4"

/**
 * The heading over a group of list items.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listGroupLabel = menuLabel

/**
 * A hairline between groups of list items.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listSeparator = menuSeparator

/**
 * The message shown when a list has no options. It hides itself when empty.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const listEmpty = "px-2.5 py-6 text-center text-sm text-fg-subtle empty:hidden"

/*
 * Field states match `Input`'s `fieldSurface`: hover tints toward `ink` (darker in light, lighter in
 * dark), focus turns the well into the page in light but keeps the fill in dark (the page colour would
 * read as a hole), and invalid tints it red. Hover skips a focused field, so a resting pointer doesn't
 * keep it tinted.
 */
/**
 * The hover tint for a field. It skips a field that has focus, so a resting pointer does not keep it tinted.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const fieldHover = "hover:not-focus-within:bg-[color-mix(in_srgb,var(--color-field),var(--color-ink)_3%)]"

/**
 * For a shell wrapping an input.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const fieldFocusWithin = [
  "field-surface",
  "focus-within:bg-bg dark:focus-within:bg-field",
  "focus-within:shadow-[inset_0_0_0_1px_var(--color-hairline),var(--shadow-focus)]",
  "has-[[aria-invalid=true]]:bg-danger-tint/70",
  "has-[[aria-invalid=true]]:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_32%,transparent)]",
  "has-[[aria-invalid=true]:focus]:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)]",
  "has-disabled:pointer-events-none has-disabled:opacity-50"
].join(" ")

/**
 * Class names for a field-like trigger button. `size` is `sm`, `md` or `lg` and defaults to `md`.
 * @category styling
 * @stability unstable
 * @since 0.0.1
 */
export const fieldTrigger = cva(
  [
    "group/trigger relative inline-flex w-full min-w-0 items-center gap-2 surface-control font-[450] text-start text-fg outline-none",
    "transition-[background-color,box-shadow] duration-150",
    "focus-ring",
    "aria-invalid:bg-danger-tint/70 aria-invalid:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_32%,transparent)]",
    "aria-invalid:focus-visible:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)] aria-invalid:data-open:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)]",
    "data-disabled:pointer-events-none data-disabled:opacity-50 data-placeholder:text-fg-subtle"
  ],
  {
    variants: {
      size: {
        sm: "h-(--control-sm) rounded-sm px-2 text-xs",
        md:
          "h-(--control-md) rounded-md px-2.5 text-[13px] pointer-coarse:h-(--control-touch) pointer-coarse:text-base",
        lg: "h-(--control-lg) pointer-coarse:h-(--control-touch) rounded-lg px-4 text-base"
      }
    },
    defaultVariants: { size: "md" }
  }
)
