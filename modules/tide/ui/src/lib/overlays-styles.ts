/*
 * The one source for popup surfaces: menus, popovers, hover cards, tooltips, dialogs, sheets and
 * toasts. Every popup stays in the page theme (Aave): `bg-popover` is white in light and one step
 * above the page in dark, raised by a ring-plus-drop shadow that has its own dark values. Select,
 * Combobox and Autocomplete popups should read from here too, so a list looks like a menu.
 */

/** Aave's enterPop: 100ms from 96% out of the trigger, mirrored on exit. */
export const popupMotion =
  "origin-(--transform-origin) transition-[opacity,scale] duration-100 ease-out starting:scale-96 starting:opacity-0 ending:scale-96 ending:opacity-0 motion-reduce:transition-opacity"

/** Menus and list popups: the in-theme surface with a ring, 14px corners and a 6px inset. */
export const menuSurface = `z-50 rounded-lg bg-popover p-1.5 text-fg shadow-menu outline-none ${popupMotion}`

/** Popovers and hover cards: the same surface, sized by their content. */
export const floatingSurface = `z-50 bg-popover text-fg shadow-popover outline-none ${popupMotion}`

/** One grey step off the page with a ring, so it reads in both themes without inverting. */
export const tooltipSurface = `z-50 bg-tooltip text-tooltip-fg shadow-popover outline-none ${popupMotion}`

/** A popup that becomes a bottom sheet on phones: full width, top corners only, clear of the home bar. */
export const sheetPresentation =
  "data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:pb-[max(8px,env(safe-area-inset-bottom))]"

/** A row in a menu: 34px, 8px corners, 2px apart (like list popups), a state layer for hover and keyboard highlight. */
export const menuItem =
  "relative flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] leading-5 font-semibold text-fg outline-none select-none transition-[background-color,color] duration-75 data-highlighted:bg-hover active:bg-pressed data-disabled:opacity-40 data-pending:opacity-60 [&_svg]:size-[18px] [&_svg]:shrink-0"

/** Small heading over a group of items. */
export const menuLabel = "px-2.5 pt-2 pb-1 text-[12px] leading-4 font-medium text-fg-subtle"

/** Full-bleed hairline between groups. */
export const menuSeparator = "-mx-1.5 my-1.5 h-px bg-border"

/** A shortcut hint inside an item, like ⌘K. */
export const shortcutText = "ms-auto ps-5 font-sans text-[13px] font-normal tracking-[0.02em] text-fg-subtle tabular"

export const backdrop =
  "fixed inset-0 z-50 bg-scrim transition-opacity duration-100 ease-out starting:opacity-0 ending:opacity-0 motion-reduce:transition-none"

export const dialogSurface =
  `fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(400px,calc(100%-2rem))] flex-col overflow-hidden rounded-2xl bg-popover text-fg shadow-overlay outline-none transition-opacity duration-100 starting:opacity-0 ending:opacity-0 motion-reduce:transition-none`

/** Drawers and sheets: the same surface as a dialog; the drawer itself moves them. */
export const sheetSurface = `bg-popover text-fg shadow-overlay`

export const iconCloseButton =
  "absolute top-3 right-3 z-10 grid size-8 place-items-center rounded-full text-icon transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-fg active:scale-90 active:bg-pressed focus-ring"
