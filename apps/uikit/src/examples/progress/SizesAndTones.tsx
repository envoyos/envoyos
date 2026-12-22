/**
 * Progress example: the three track sizes and the fill tones, including complete, failed and canceled bars.
 * @stability unstable
 * @since 0.0.1
 */
import { Progress } from "@envoyos/ui/progress"

/**
 * The three track sizes and the fill tones, including complete, failed and canceled bars.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function SizesAndTones() {
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-6">
      <Progress value={40} size="sm" aria-label="Small, accent" />
      <Progress value={64} size="md" tone="ink" aria-label="Medium, ink" />
      <Progress value={82} size="lg" tone="valid" aria-label="Large, valid" />
      <Progress value={100} label="Upload complete" showValue />
      <Progress value={0} label="Not started" showValue />
      <Progress value={100} tone="danger" label="Sync failed" showValue />
      <Progress value={60} tone="neutral" label="Import canceled" showValue />
    </div>
  )
}
