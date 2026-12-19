/**
 * Canvas sizing and local artwork shared by the space wallpapers.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export function upload(device, image, columns = 1) {
  // Split wide maps into array layers to fit WebGPU's 8192-pixel baseline.
  const width = image.width / columns
  const size = [width, image.height, columns]
  const texture = device.createTexture({
    size,
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
  })

  for (let i = 0; i < columns; i++) {
    device.queue.copyExternalImageToTexture(
      { source: image, origin: [i * width, 0] },
      { texture, origin: [0, 0, i] },
      [width, image.height]
    )
  }

  return texture.createView()
}

// A sustained miss matters more than a slow first shader compile or a suspended tab.
/** @internal */
export function resolution(canvas, limit) {
  let last
  let frames = 0
  let duration = 0
  let stalls = 0

  return (fps) => {
    if (canvas.width > limit) {
      canvas.width = limit
      canvas.height = Math.round(limit * 9 / 16)
    }
    const now = performance.now()
    const interval = last === undefined ? 0 : now - last
    last = now

    stalls = interval > 500 ? stalls + 1 : 0
    if (!fps || !interval || stalls === 1) {
      frames = 0
      duration = 0
      return
    }

    duration += interval
    frames++
    if (frames < 20 && stalls < 3) return

    const load = duration * fps / (1000 * frames)
    duration = 0
    frames = 0
    if (load < 1.27 || canvas.width <= 832) return

    stalls = 0
    const width = Math.max(832, Math.round(canvas.width / Math.min(2, Math.sqrt(load))))
    canvas.width = width
    canvas.height = Math.round(width * 9 / 16)
  }
}
