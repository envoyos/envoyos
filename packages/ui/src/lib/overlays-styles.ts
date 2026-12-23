/**
 * Class strings shared by the kit's popups, menus, dialogs, sheets and tooltips.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Keep the popup anchored to its trigger during scale transitions.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const popupMotion =
  "origin-(--transform-origin) transition-[opacity,scale] duration-100 ease-quick-out starting:scale-[0.99] starting:opacity-0 ending:scale-[0.99] ending:opacity-0 motion-reduce:transition-opacity"

/**
 * Menus and list popups: the in-theme surface with an inset matching the separator bleed.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const menuSurface =
  `popup-surface z-50 rounded-xl bg-popover p-1.5 text-fg shadow-menu outline-none ${popupMotion}`

/**
 * Popovers and hover cards: the same surface, sized by their content.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const floatingSurface = `popup-surface z-50 bg-popover text-fg shadow-popover outline-none ${popupMotion}`

/**
 * One grey step off the page with a ring, so it reads in both themes without inverting.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const tooltipSurface = `z-50 bg-tooltip text-tooltip-fg shadow-popover outline-none ${popupMotion}`

/**
 * A popup that becomes a bottom sheet on phones: full width, top corners only, clear of the home bar.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const sheetPresentation =
  "data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-none data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:pb-[max(8px,env(safe-area-inset-bottom))]"

/**
 * Use larger targets for touch without changing desktop menu density.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const menuItem =
  "relative flex min-h-8 pointer-coarse:min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] leading-5 font-[450] tracking-normal text-fg outline-none select-none transition-[background-color,color] duration-150 data-highlighted:duration-0 data-highlighted:bg-hover active:bg-pressed data-disabled:opacity-40 data-pending:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0"

/**
 * Small heading over a group of items.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const menuLabel = "px-2.5 pt-2 pb-1 text-[12px] leading-4 font-medium text-fg-subtle"

/**
 * Full-bleed hairline between groups.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const menuSeparator = "-mx-1.5 my-1.5 h-[0.5px] bg-hairline"

/**
 * A shortcut hint inside an item, like ⌘K.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const shortcutText = "ms-auto ps-5 font-sans text-[13px] font-normal tracking-[0.02em] text-fg-subtle tabular"

/**
 * The dimmed scrim behind a dialog or drawer. It fades in and out, without a transition for reduced motion.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const backdrop =
  "fixed inset-0 z-50 bg-scrim transition-opacity duration-100 ease-quick-out starting:opacity-0 ending:opacity-0 motion-reduce:transition-none"

/**
 * The centered panel of a dialog. It is at most 400px wide and fits within the viewport height.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const dialogSurface =
  `panel-surface fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[min(400px,calc(100%-2rem))] flex-col overflow-hidden rounded-[21px] bg-panel text-fg shadow-overlay outline-[0.5px] -outline-offset-[0.5px] outline-border transition-opacity duration-100 starting:opacity-0 ending:opacity-0 motion-reduce:transition-none`

/**
 * Drawers and sheets: the same surface as a dialog; the drawer itself moves them.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const sheetSurface =
  `panel-surface bg-panel text-fg shadow-overlay outline-[0.5px] -outline-offset-[0.5px] outline-border`

/**
 * The close button pinned to the top end corner of a dialog or sheet, so it mirrors in right-to-left layouts.
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const iconCloseButton =
  "absolute top-3 end-3 z-10 grid size-8 place-items-center rounded-sm text-icon transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-fg active:bg-pressed focus-ring"

/**
 * The gap in pixels between a trigger and the popup it opens, the same for every menu, list, popover and tooltip.
 *
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const POPUP_OFFSET = 6

/**
 * The hover card's gap in pixels: a little further out, so the pointer crossing to it doesn't brush its edge.
 *
 * @stability unstable
 * @category overlays
 * @since 0.0.1
 */
export const HOVER_OFFSET = 10
