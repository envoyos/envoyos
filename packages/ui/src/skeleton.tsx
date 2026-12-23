/**
 * Skeleton loading placeholders drawn over the real content. The bars come from `styles/skeleton.css`.
 * @stability unstable
 * @since 0.0.1
 */
import { type CSSProperties, type ReactNode, Suspense, useEffect, useLayoutEffect, useRef } from "react"

/** Heights of content last shown under an `id`, for a skeleton with nothing to draw from. */
const shapes = new Map<string, number>()

const FALLBACK_HEIGHT = 48

type Length = string | number

/**
 * Props for `SkeletonBox`: a fixed bar for a skeleton drawn by hand.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SkeletonBoxProps = {
  readonly height?: Length
  readonly width?: Length
  readonly radius?: Length
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * One bar of a fixed size. It pulses on its own, so it needs no `Skeleton` around it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SkeletonBox({ height = 16, width = "100%", radius = 6, className, style }: SkeletonBoxProps) {
  return (
    <span
      data-skeleton-box=""
      aria-hidden="true"
      className={className}
      style={{ height, width, borderRadius: radius, ...style }}
    />
  )
}

type SharedProps = {
  /** Shows the skeleton, even over `data`. With `data`, it also shows while there is none. */
  readonly loading?: boolean | undefined
  /** Remembers the content's height under this key, for a skeleton that has nothing else to draw from. */
  readonly id?: string | undefined
  /** Read to screen readers while loading, in place of the skeleton, like "Loading profile". */
  readonly label?: string | undefined
  /** Shown while loading instead of the content. */
  readonly skeleton?: ReactNode
  readonly empty?: boolean | undefined
  readonly emptyMessage?: ReactNode
  /** Shown instead of the content when set. */
  readonly error?: ReactNode
  /** Called once content has come in over a skeleton. */
  readonly onReveal?: (() => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
}

type ChildrenProps = SharedProps & {
  readonly children: ReactNode
  readonly data?: never
  readonly sample?: never
}

type RenderProps<T> = SharedProps & {
  /** Loading while `null` or `undefined`, unless `loading` says otherwise. */
  readonly data: T | null | undefined
  /** Stands in for `data` to draw the skeleton before any has loaded. */
  readonly sample?: T
  readonly children: (data: T) => ReactNode
}

/**
 * Props for `Skeleton`: plain children with `loading`, or `data` and a render function.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SkeletonProps<T = unknown> = ChildrenProps | RenderProps<T>

/**
 * Wrap what you render once the data arrives. While it loads, the content is laid out unseen, hidden from
 * assistive technology, and drawn as bars in its own shape, so nothing moves when it arrives.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Skeleton<T>(props: SkeletonProps<T>) {
  const { loading, id, label, skeleton, empty, emptyMessage, error, onReveal, className, style } = props
  // Only the render form passes a function, so it alone carries `data` and `sample`.
  const render = typeof props.children === "function" ? props as RenderProps<T> : undefined
  const waiting = loading ?? (render !== undefined && render.data == null)
  const root = useRef<HTMLDivElement>(null)
  const waited = useRef(waiting)

  useEffect(() => {
    if (waited.current && !waiting) onReveal?.()
    waited.current = waiting
  }, [onReveal, waiting])

  useLayoutEffect(() => {
    if (waiting || id === undefined || !root.current) return
    shapes.set(id, root.current.offsetHeight)
  })

  if (waiting) {
    const drawn = skeleton ??
      (render ? render.sample === undefined ? undefined : render.children(render.sample) : props.children as ReactNode)

    return (
      <div ref={root} data-skeleton="" aria-busy="true" className={className} style={style}>
        {label && <span role="status" className="sr-only">{label}</span>}
        <div data-skeleton-pane="" data-skeleton-loading="" aria-hidden="true" inert>
          {drawn ?? <SkeletonBox height={(id !== undefined && shapes.get(id)) || FALLBACK_HEIGHT} />}
        </div>
      </div>
    )
  }

  const content = error ?? (empty && emptyMessage !== undefined
    ? emptyMessage
    : render
    ? render.data == null ? null : render.children(render.data)
    : props.children as ReactNode)

  return (
    <div ref={root} data-skeleton="" className={className} style={style}>
      <div data-skeleton-pane="">{content}</div>
    </div>
  )
}

/**
 * Props for `SkeletonSuspense`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SkeletonSuspenseProps = {
  readonly children: ReactNode
  /** The content rendered from sample data, drawn as the fallback. Without it, a bar the height last shown. */
  readonly skeleton?: ReactNode
  /** Remembers the content's height under this key. */
  readonly id?: string | undefined
  /** Read to screen readers while suspended, in place of the skeleton. */
  readonly label?: string | undefined
  /** Called once content has come in over the skeleton. */
  readonly onReveal?: (() => void) | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
}

/**
 * A Suspense boundary whose fallback is a skeleton of `skeleton`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SkeletonSuspense({ children, skeleton, id, label, onReveal, className, style }: SkeletonSuspenseProps) {
  return (
    <Suspense
      fallback={
        <Skeleton loading id={id} label={label} className={className} style={style}>
          {skeleton}
        </Skeleton>
      }
    >
      <Revealed id={id} onReveal={onReveal} className={className} style={style}>{children}</Revealed>
    </Suspense>
  )
}

function Revealed({ onReveal, ...props }: Omit<SkeletonSuspenseProps, "skeleton" | "label">) {
  // Content mounts once per suspension, so mounting is the reveal.
  useEffect(() => {
    onReveal?.()
  }, [])

  return <Skeleton {...props} loading={false} />
}

/**
 * Marks the tree that shows kit skeletons. They are drawn by the kit stylesheet and need no runtime setup, so it
 * renders its children as they are.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SkeletonProvider({ children }: { readonly children: ReactNode }) {
  return children
}
