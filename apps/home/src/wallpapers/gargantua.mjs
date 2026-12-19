/**
 * Gargantua's sky, orbiting gas and foreground moon. The worker and portable player share this scene.
 * @stability unstable
 * @since 0.0.1
 */
import * as THREE from "three"

// oxlint-disable-next-line effect/no-js-extension-imports -- The portable package imports browser modules.
import { sky } from "./accretion.mjs"

const samples = 1536
const steps = 384

// Schwarzschild null geodesics in units G = M = c = 1. In the orbital plane
// u = 1/r obeys u'' = 3u² - u. The disk intersects the plane at angles π apart.
// Integrate once per impact parameter, storing both intersections in a filterable texture.
function geodesics() {
  const rays = new Uint16Array(samples * steps * 2)
  const h = Math.PI / (steps - 1)

  for (let i = 1; i < samples; i++) {
    const impact = 32 * i / (samples - 1)
    let u = 0
    let previous = -Math.sin(h) / impact

    for (let j = 1; j < steps * 2 - 1; j++) {
      const next = 2 * u - previous + h * h * (3 * u * u - u)
      if (next <= 0) break

      previous = u
      u = next

      // Saturate captured rays so interpolation never brings them back out of the shadow.
      const value = THREE.DataUtils.toHalfFloat(Math.min(.5, u))
      const first = j <= steps - 1
      const row = first ? j : j - steps + 1
      rays[(i + samples * row) * 2 + (first ? 0 : 1)] = value

      if (j === steps - 1) rays[i * 2 + 1] = value
      if (u >= .5) {
        previous = .5
        u = .5
      }
    }
  }

  return rays
}

function turbulence() {
  const field = new Uint8Array(512 * 512 * 4)
  let seed = 7219
  for (let i = 0; i < field.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    field[i] = seed >>> 24
  }

  return field
}

function buffer(device, values, usage) {
  const target = device.createBuffer({ size: values.byteLength, usage: usage | GPUBufferUsage.COPY_DST })
  device.queue.writeBuffer(target, 0, values)

  return target
}

function texture(device, width, height, format, values) {
  const noise = format === "rgba8unorm"
  const target = device.createTexture({
    mipLevelCount: noise ? 2 : 1,
    size: [width, height],
    format,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  })
  device.queue.writeTexture({ texture: target }, values, { bytesPerRow: width * 4 }, [width, height])

  // A half-resolution mip suppresses flicker in the narrow bands of lensed gas.
  if (noise) {
    const reduced = new Uint8Array(width * height)
    const row = width * 4

    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        for (let c = 0; c < 4; c++) {
          const i = y * row + x * 4 + c

          reduced[y * width + x * 2 + c] = (values[i] + values[i + 4] + values[i + row] + values[i + row + 4]) / 4
        }
      }
    }

    device.queue.writeTexture({ texture: target, mipLevel: 1 }, reduced, { bytesPerRow: row / 2 }, [
      width / 2,
      height / 2
    ])
  }

  return target.createView()
}

// A sustained miss matters more than a slow first shader compile or a suspended tab.
function resolution(canvas) {
  let last
  let frames = 0
  let duration = 0

  return (fps) => {
    const now = performance.now()
    const interval = last === undefined ? 0 : now - last
    last = now

    if (!fps || !interval || interval > 500) {
      frames = 0
      duration = 0
      return
    }

    duration += interval
    frames++
    if (frames < 20) return

    const load = duration * fps / (1000 * frames)
    duration = 0
    frames = 0
    if (load < 1.27 || canvas.width <= 832) return

    const width = Math.max(832, Math.round(canvas.width / Math.sqrt(load)))
    canvas.width = width
    canvas.height = Math.round(width * 9 / 16)
  }
}

/** @internal */
export function prepareGargantua(canvas, device) {
  const context = canvas.getContext("webgpu")
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: "opaque" })

  const module = device.createShaderModule({ code: sky })
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module,
      entryPoint: "project",
      buffers: [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }]
    },
    fragment: { module, entryPoint: "expose", targets: [{ format }] },
    primitive: { cullMode: "back" }
  })

  // Draw the inside of the sky sphere, then the sunlit face of the moon with the same mesh.
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(45, 16 / 9, .1, 100)
  const sphere = new THREE.SphereGeometry(1, 64, 40)
  const heavens = new THREE.Mesh(sphere)
  const moon = new THREE.Mesh(sphere)
  heavens.scale.setScalar(-50)
  moon.scale.setScalar(.066)
  scene.add(heavens, moon)

  const vertices = buffer(device, sphere.attributes.position.array, GPUBufferUsage.VERTEX)
  const indices = buffer(device, sphere.index.array, GPUBufferUsage.INDEX)
  // WGSL Frame holds three matrices followed by two aligned 16-byte slots.
  const frame = new Float32Array(56)
  const uniforms = buffer(device, frame, GPUBufferUsage.UNIFORM)
  const linear = { minFilter: "linear", magFilter: "linear" }
  const bindings = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniforms } },
      { binding: 1, resource: texture(device, samples, steps, "rg16float", geodesics()) },
      { binding: 2, resource: device.createSampler(linear) },
      { binding: 3, resource: texture(device, 512, 512, "rgba8unorm", turbulence()) },
      {
        binding: 4,
        resource: device.createSampler({
          ...linear,
          mipmapFilter: "linear",
          addressModeU: "repeat",
          addressModeV: "repeat"
        })
      }
    ]
  })
  const adjust = resolution(canvas)

  camera.projectionMatrix.toArray(frame)
  heavens.updateMatrixWorld()
  heavens.matrixWorld.toArray(frame, 16)

  return (seconds, disabled, fps) => {
    adjust(fps)

    const phase = disabled.has("Moon") ? 0 : seconds * .022
    moon.position.set(-.476 + .11 * Math.sin(phase), .585 + .071 * Math.sin(phase * 2), -5 + .11 * Math.cos(phase))
    scene.updateMatrixWorld()

    const projection = 540 * camera.projectionMatrix.elements[5] / -moon.position.z

    moon.matrixWorld.toArray(frame, 32)
    frame[48] = moon.position.x * projection
    frame[49] = -moon.position.y * projection
    frame[50] = disabled.has("Disk") ? 0 : seconds
    frame[51] = disabled.has("Stars") ? 0 : seconds
    frame[52] = disabled.has("Glow") ? 0 : .85 + .15 * Math.sin(seconds * .74)
    device.queue.writeBuffer(uniforms, 0, frame)

    const encoder = device.createCommandEncoder()
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" }]
    })

    pass.setPipeline(pipeline)
    pass.setBindGroup(0, bindings)
    pass.setVertexBuffer(0, vertices)
    pass.setIndexBuffer(indices, "uint16")
    pass.drawIndexed(sphere.index.count, 2)
    pass.end()
    device.queue.submit([encoder.finish()])
  }
}
