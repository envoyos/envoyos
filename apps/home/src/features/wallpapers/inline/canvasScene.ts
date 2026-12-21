/**
 * Player for a built-in scene exported as a portable web wallpaper. `model/builtins.tsx` serializes
 * {@link canvasScene} with its source text, so the function must reference nothing outside its body.
 *
 * @stability unstable
 * @since 0.0.1
 */

type Draw = (elapsed: number, disabled: ReadonlySet<string>, fps: number) => void
type GpuRenderer = (canvas: HTMLCanvasElement, device: GPUDevice, bitmaps: ReadonlyArray<ImageBitmap>) => Draw
type CanvasRenderer = (
  images: ReadonlyArray<HTMLImageElement>
) => (context: CanvasRenderingContext2D, elapsed: number, disabled: ReadonlySet<string>) => void

interface Wallpaper {
  readonly settings: Readonly<Record<string, unknown>>
  readonly fps: number
  readonly asset: (name: string) => string
  readonly onSettingsChange: (listener: () => void) => () => void
}

/**
 * How the exported page draws the scene: the renderer's export name, the images it decodes, the layer count and
 * whether it draws with WebGPU.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SceneOptions {
  readonly gpu: boolean
  readonly renderer: string
  readonly images: ReadonlyArray<string>
  readonly layers: number
}

/**
 * Decodes the scene's images and draws it on the page's canvas every frame until every layer is off. A WebGPU
 * scene without an adapter, or one whose device is lost, shows its still poster instead.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export async function canvasScene(
  wallpaper: Wallpaper,
  renderers: Readonly<Record<string, unknown>>,
  options: SceneOptions
) {
  const canvas = document.querySelector("canvas")!

  async function decode(paths: ReadonlyArray<string>) {
    return Promise.all(paths.map(async (path) => {
      const img = new Image()
      img.src = wallpaper.asset(path)
      await img.decode()
      return img
    }))
  }

  let draw: Draw | null | undefined
  let disabled = new Set<string>()
  let elapsed = 0

  function update() {
    disabled = new Set(Object.keys(wallpaper.settings).filter((key) => !wallpaper.settings[key]))
    draw?.(elapsed, disabled, wallpaper.fps)
  }

  if (options.gpu) {
    const poster = () => {
      draw = null
      if (!canvas.isConnected) return

      const image = new Image()
      image.src = wallpaper.asset("preview.webp")
      image.className = "still"
      canvas.replaceWith(image)
    }

    try {
      const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" })
      const device = await adapter?.requestDevice({
        requiredLimits: { maxTextureDimension2D: adapter.limits.maxTextureDimension2D }
      })

      if (device) {
        void device.lost.then(poster)
        device.addEventListener("uncapturederror", poster)
        const resize = () => {
          canvas.width = Math.min(
            15360,
            device.limits.maxTextureDimension2D,
            Math.round(canvas.clientWidth * devicePixelRatio)
          )
          canvas.height = Math.round(canvas.width * 9 / 16)
        }
        resize()
        const images = await decode(options.images)
        const bitmaps = await Promise.all(images.map((image) => createImageBitmap(image)))
        draw = (renderers[options.renderer] as GpuRenderer)(canvas, device, bitmaps)
        for (const bitmap of bitmaps) bitmap.close()
        window.addEventListener("resize", () => {
          if (!draw) return
          resize()
          update()
        })
      } else poster()
    } catch {
      poster()
    }
  } else {
    const images = await decode(options.images)
    const context = canvas.getContext("2d", { alpha: false })!
    context.scale(1.2, 1.2)
    const paint = (renderers[options.renderer] as CanvasRenderer)(images)
    draw = (time, off) => paint(context, time, off)
  }

  function animate(time: number) {
    if (!draw) return
    elapsed = time / 1000
    if (disabled.size < options.layers) draw(elapsed, disabled, wallpaper.fps)
    requestAnimationFrame(animate)
  }

  if (draw) {
    update()
    wallpaper.onSettingsChange(update)
    requestAnimationFrame(animate)
  }
}
