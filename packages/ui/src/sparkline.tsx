import { useId } from "react"
import { cn } from "./lib/cn.ts"

export function Sparkline({ points, className }: { points: ReadonlyArray<number>; className?: string }) {
  const gradient = useId()
  if (points.length < 2 || !points.every(Number.isFinite)) return null

  const min = Math.min(...points)
  const range = Math.max(...points) - min
  const path = points.map((point, i) =>
    (i ? "L" : "M") + i * 240 / (points.length - 1) + " " + (range ? 36 - 32 * (point - min) / range : 20)
  ).join(" ")

  return (
    <svg
      role="img"
      aria-label={"Last " + points.length + " samples, minimum " + min + ", maximum " + (min + range)}
      className={cn("h-10 w-full text-accent", className)}
      viewBox="0 0 240 40"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".2" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path + " L240 40 H0Z"} fill={"url(#" + gradient + ")"} />
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
