/**
 * A dawn pass above the Mediterranean, projected from a low orbit.
 * @stability unstable
 * @since 0.0.1
 */
// oxlint-disable-next-line effect/no-js-extension-imports -- Exported modules run directly in browsers.
import { earth } from "./atmosphere.mjs"
// oxlint-disable-next-line effect/no-js-extension-imports -- Exported modules run directly in browsers.
import { resolution, upload } from "./webgpu.mjs"

// Only decode the large satellite tiles when the display can resolve them.
/** @internal */
export function dawnMaps(width, limit) {
  const detailed = width >= 2560
  return [
    width >= 3840 && limit >= 6720 ? "black-marble-hd.webp" : "black-marble.webp",
    detailed && limit >= 8192 ? "weather-hd.webp" : "weather.webp"
  ]
}

/** @internal */
export function prepareDawn(canvas, device, [cities, clouds]) {
  const context = canvas.getContext("webgpu")
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: "opaque" })

  const module = device.createShaderModule({ code: earth })
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module, entryPoint: "sky" },
    fragment: { module, entryPoint: "dawn", targets: [{ format }] }
  })
  const state = new Float32Array(8)
  const uniforms = device.createBuffer({
    size: state.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  })
  const bindings = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniforms } },
      { binding: 1, resource: upload(device, cities, 2) },
      { binding: 2, resource: upload(device, clouds) },
      { binding: 3, resource: device.createSampler({ minFilter: "linear", magFilter: "linear" }) }
    ]
  })
  const adjust = resolution(canvas, device.limits.maxTextureDimension2D)

  return (seconds, disabled, fps) => {
    adjust(fps)

    state[0] = canvas.width
    state[1] = canvas.height
    state[2] = disabled.has("Orbit") ? 0 : seconds
    state[3] = disabled.has("Sunrise") ? 0 : seconds
    state[4] = disabled.has("Clouds") ? 0 : seconds
    state[5] = disabled.has("Lightning") ? -1 : seconds
    state[6] = disabled.has("Starlight") ? 0 : seconds
    device.queue.writeBuffer(uniforms, 0, state)

    const encoder = device.createCommandEncoder()
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" }]
    })

    pass.setPipeline(pipeline)
    pass.setBindGroup(0, bindings)
    pass.draw(3)
    pass.end()
    device.queue.submit([encoder.finish()])
  }
}
