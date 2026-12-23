/**
 * Loads `motion`'s animation features after first paint for the kit's `m` components.
 * @stability unstable
 * @since 0.0.1
 */
import { LazyMotion } from "motion/react"
import type { ReactNode } from "react"

const features = () => import("./motion-features.ts").then((module) => module.domMax)

/**
 * Wraps a kit component that renders `m` elements. They render at once and start animating when the features
 * arrive, and the import runs once however many components ask for it.
 * @stability unstable
 * @category motion
 * @since 0.0.1
 */
export function KitMotion({ children }: { readonly children: ReactNode }) {
  return <LazyMotion features={features}>{children}</LazyMotion>
}
