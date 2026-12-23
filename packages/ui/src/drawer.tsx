/**
 * Drawer that slides in from an edge, with snap points and wheel expansion. Wraps the UI SDK drawer.
 * @stability unstable
 * @since 0.0.1
 */
import {
  createDrawerController,
  Drawer as DrawerRoot,
  DrawerBackdrop,
  DrawerClose as DrawerClosePrimitive,
  DrawerContent as DrawerContentPrimitive,
  type DrawerController,
  DrawerDescription as DrawerDescriptionPrimitive,
  DrawerHandle as DrawerHandlePrimitive,
  DrawerTitle as DrawerTitlePrimitive,
  DrawerTrigger as DrawerTriggerPrimitive,
  type SnapPoint
} from "@ui-sdk/react/drawer"
import type { VariantProps } from "class-variance-authority"
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useMemo,
  useState,
  type WheelEvent
} from "react"

import { buttonVariants } from "./button.tsx"
import { XIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { iconCloseButton, sheetSurface } from "./lib/overlays-styles.ts"

export { createDrawerController } from "@ui-sdk/react/drawer"

type ButtonLook = VariantProps<typeof buttonVariants>

/** What a wheel over the content needs to grow a drawer that rests below its largest snap point. */
interface WheelExpansion {
  readonly controller: Pick<DrawerController, "getSnapPoint" | "setSnapPoint">
  readonly largest: SnapPoint
}

const WheelExpansionContext = createContext<WheelExpansion | null>(null)

/**
 * Props for `Drawer`. They match the UI SDK drawer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DrawerProps = ComponentProps<typeof DrawerRoot>

/**
 * `expandOnScroll` only follows touch and pointer drags, so a mouse wheel over a sheet resting at a
 * smaller snap point would do nothing while the rest of its content sits below the screen. The
 * drawer gets a controller (yours, or its own) so the content can grow it on a wheel, too. The wheel grows it to the
 * last of `snapPoints`, so list them from smallest to largest when `expandOnScroll` is on.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Drawer(props: DrawerProps) {
  const [ownController] = useState(createDrawerController)
  const controller = props.controller ?? ownController
  const { expandOnScroll, snapPoints } = props
  const largest = expandOnScroll === true && snapPoints !== undefined && snapPoints.length > 1
    ? snapPoints.at(-1)
    : undefined
  const expansion = useMemo(
    () => (largest === undefined ? null : { controller, largest }),
    [controller, largest]
  )

  return (
    <WheelExpansionContext value={expansion}>
      <DrawerRoot {...props} controller={controller} />
    </WheelExpansionContext>
  )
}

/**
 * Props for `DrawerTrigger`. Button look props apply only when `render` is not set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DrawerTriggerProps =
  & Omit<ComponentProps<typeof DrawerTriggerPrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

/**
 * Opens the drawer. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerTrigger({
  className,
  variant = "secondary",
  size,
  shape,
  block,
  ...props
}: DrawerTriggerProps) {
  return (
    <DrawerTriggerPrimitive
      {...props}
      className={cn(!props.render && buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}

/**
 * Props for `DrawerContent`. `grip` defaults to `true` and `showClose` to `false`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DrawerContentProps =
  & Omit<
    ComponentProps<typeof DrawerContentPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    /** The grabber bar on bottom sheets. Use DrawerHandle instead when there are snap points. */
    readonly grip?: boolean
    readonly showClose?: boolean
  }

/**
 * The drawer positions and moves the sheet; this only gives it a size, surface and corners.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerContent({
  className,
  children,
  grip = true,
  showClose = false,
  onWheel,
  ...props
}: DrawerContentProps) {
  const labels = useUiLabels()
  const expansion = use(WheelExpansionContext)
  const wheel = useCallback(
    (event: WheelEvent<HTMLDivElement>) => {
      onWheel?.(event)
      if (expansion === null || event.deltaY <= 0) {
        return
      }
      const current = expansion.controller.getSnapPoint()
      if (current !== null && current !== expansion.largest) {
        expansion.controller.setSnapPoint(expansion.largest)
      }
    },
    [expansion, onWheel]
  )

  return (
    <>
      <DrawerBackdrop className="fixed inset-0 z-50 bg-scrim" />
      <DrawerContentPrimitive
        {...props}
        onWheel={wheel}
        className={cn(
          sheetSurface,
          "group/drawer relative flex flex-col outline-none",
          // Floats 8px off its edge with every corner rounded, like a card set down on the page.
          "rounded-xl",
          "data-[side=bottom]:mx-auto data-[side=bottom]:mb-[max(8px,env(safe-area-inset-bottom))] data-[side=bottom]:max-h-[calc(90dvh-8px)] data-[side=bottom]:w-[calc(100%-16px)] data-[side=bottom]:max-w-[520px]",
          "data-[side=top]:mx-auto data-[side=top]:mt-2 data-[side=top]:w-[calc(100%-16px)] data-[side=top]:max-w-[520px]",
          "data-[side=left]:m-2 data-[side=left]:h-[calc(100%-16px)] data-[side=left]:w-[min(360px,88vw)]",
          "data-[side=right]:m-2 data-[side=right]:h-[calc(100%-16px)] data-[side=right]:w-[min(360px,88vw)]",
          className
        )}
      >
        {grip ?
          (
            <span
              aria-hidden="true"
              className="mx-auto mt-2.5 hidden h-[5px] w-9 shrink-0 rounded-full bg-field-2 group-data-[side=bottom]/drawer:block"
            />
          ) :
          null}
        {children}
        {showClose ?
          (
            <DrawerClosePrimitive aria-label={labels.close ?? "Close"} className={iconCloseButton}>
              <XIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
            </DrawerClosePrimitive>
          ) :
          null}
      </DrawerContentPrimitive>
    </>
  )
}

/**
 * A grabber that is also a button: press to step through snap points, arrows to move one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerHandle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DrawerHandlePrimitive>>) {
  return (
    <DrawerHandlePrimitive
      {...props}
      className={cn(
        "group/handle mx-auto grid h-6 w-16 shrink-0 cursor-grab place-items-center rounded-full outline-none focus-ring active:cursor-grabbing",
        className
      )}
    >
      <span className="h-[5px] w-9 rounded-full bg-field-2 transition-[background-color,width] duration-200 ease-snappy group-hover/handle:bg-border-strong group-data-expanded/handle:w-6" />
    </DrawerHandlePrimitive>
  )
}

/**
 * Top section of a drawer. Stacks the title and description.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerHeader({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex shrink-0 flex-col gap-1.5 px-6 pt-5 pb-4", className)} />
}

/**
 * Accessible name of the drawer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerTitle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DrawerTitlePrimitive>>) {
  return (
    <DrawerTitlePrimitive
      {...props}
      className={cn("text-lg leading-[22px] font-semibold tracking-[-0.016em] text-fg", className)}
    />
  )
}

/**
 * Accessible description of the drawer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerDescription({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DrawerDescriptionPrimitive>>) {
  return (
    <DrawerDescriptionPrimitive
      {...props}
      className={cn("text-[15px] leading-[21px] text-fg-muted text-pretty", className)}
    />
  )
}

/**
 * A scroll container clips whatever paints outside its box, so the body keeps 4px of room on top
 * (taken back from the header with a negative margin) for a first row's ring or a focus ring.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn("-mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-4", className)}
    />
  )
}

/**
 * Action row at the bottom of a drawer. It stacks its children and pins to the bottom of the surface.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerFooter({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("mt-auto flex shrink-0 flex-col gap-2 px-6 pt-2 pb-6", className)} />
}

/**
 * Props for `DrawerClose`. Button look props apply only when `render` is not set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DrawerCloseProps =
  & Omit<ComponentProps<typeof DrawerClosePrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

/**
 * Closes the drawer. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DrawerClose({
  className,
  variant = "secondary",
  size = "lg",
  shape,
  block = true,
  ...props
}: DrawerCloseProps) {
  return (
    <DrawerClosePrimitive
      {...props}
      className={cn(!props.render && buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}
