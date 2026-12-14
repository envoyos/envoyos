/**
 * Adapted from LiquiKit's glass/optics.ts and paneLens, MIT © 2026 Himanshu Aggarwal.
 * See NOTICE. Static panes only need one displacement map and one highlight layer.
 * @internal
 */
const PROFILE_SAMPLES = 512
const profile = {
  ior: 1.52,
  thickness: 5,
  base: 8,
  bevelProfile: 4,
  maxSlope: 4,
  environment: 1.4,
  rimLight: 0.8,
  rimShadow: 0.12,
  roughness: 0.28,
  specularStrength: 0.8,
  backLight: 0.45,
  lightAngle: 115,
  lightElevation: 30
}

function clamp(value: number, low: number, high: number) {
  return value < low ? low : value > high ? high : value
}

function toByte(value: number) {
  const rounded = Math.round(value)
  return rounded < 0 ? 0 : rounded > 255 ? 255 : rounded
}

function surface(
  inward: number,
  thickness: number,
  bevel: number,
  shape: number,
  maxSlope: number,
  base: number
) {
  if (inward >= 1) return { height: base + thickness, slope: 0 }
  const outward = 1 - inward
  const raised = 1 - outward ** shape
  const height = base + thickness * raised ** (1 / shape)
  const rise = raised > 1e-6
    ? thickness * outward ** (shape - 1) * raised ** (1 / shape - 1)
    : thickness * 1e6
  return { height, slope: Math.min(rise / bevel, maxSlope) }
}

type Profile = {
  magnitude: Float32Array
  tangent: Float32Array
  upward: Float32Array
  fresnel: Float32Array
  peak: number
}

function buildProfile(bevel: number): Profile {
  const magnitude = new Float32Array(PROFILE_SAMPLES)
  const tangent = new Float32Array(PROFILE_SAMPLES)
  const upward = new Float32Array(PROFILE_SAMPLES)
  const fresnel = new Float32Array(PROFILE_SAMPLES)
  const eta = 1 / profile.ior
  const f0 = ((profile.ior - 1) / (profile.ior + 1)) ** 2
  let peak = 0

  for (let index = 0; index < PROFILE_SAMPLES; index += 1) {
    const inward = index / (PROFILE_SAMPLES - 1)
    const { height, slope } = surface(
      inward,
      profile.thickness,
      bevel,
      profile.bevelProfile,
      profile.maxSlope,
      profile.base
    )
    const length = Math.hypot(slope, 1)
    const normalZ = 1 / length
    const normalXY = slope / length

    let reach = 0
    const k = 1 - eta * eta * (1 - normalZ * normalZ)
    if (k >= 0) {
      const bend = eta * normalZ - Math.sqrt(k)
      const downward = -eta + bend * normalZ
      if (downward < 0) reach = (bend * normalXY * height) / -downward
    }

    magnitude[index] = reach
    tangent[index] = normalXY
    upward[index] = normalZ
    fresnel[index] = (1 - f0) * (1 - normalZ) ** 5
    const size = Math.abs(reach)
    if (size > peak) peak = size
  }

  return { magnitude, tangent, upward, fresnel, peak }
}

function halfVector(azimuth: number, elevation: number) {
  const lightX = Math.cos(azimuth) * Math.cos(elevation)
  const lightY = -Math.sin(azimuth) * Math.cos(elevation)
  const lightZ = Math.sin(elevation)
  const length = Math.hypot(lightX, lightY, lightZ + 1) || 1
  return {
    x: lightX / length,
    y: lightY / length,
    z: (lightZ + 1) / length
  }
}

type Texture = { map: string; light: string; displacement: number }
const cache = new Map<string, Texture>()

/**
 * Generate a bounded pair of displacement and light textures for a measured pane.
 * @category constructors
 * @stability unstable
 * @since 0.0.1
 */
export function pane(width: number, height: number, corner: number, edge: number) {
  const key = [width, height, corner, edge].join("/")
  const existing = cache.get(key)
  if (existing) return existing

  const halfWidth = width / 2
  const halfHeight = height / 2
  const inradius = Math.min(halfWidth, halfHeight)
  const radius = clamp(corner, 0, inradius)
  const bevel = clamp(edge, 0.5, inradius)
  const { magnitude, tangent, upward, fresnel, peak } = buildProfile(bevel)
  const lastSample = PROFILE_SAMPLES - 1
  const perUnit = lastSample / bevel
  const azimuth = (profile.lightAngle * Math.PI) / 180
  const elevation = (profile.lightElevation * Math.PI) / 180
  const keyHalf = halfVector(azimuth, elevation)
  const echoHalf = halfVector(azimuth + Math.PI, elevation)

  const shininess = 2 / Math.max(1e-4, profile.roughness ** 4) - 2
  const lobeFloor = (1 / 512) ** (1 / shininess)

  // Bound both sampling density and retained canvas memory on oversized surfaces.
  const density = Math.min(1.5, 1024 / Math.max(width, height), Math.sqrt(240000 / (width * height)))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width * density))
  canvas.height = Math.max(1, Math.round(height * density))
  const context = canvas.getContext("2d")
  if (!context) return

  const image = context.createImageData(canvas.width, canvas.height)
  const light = context.createImageData(canvas.width, canvas.height)
  const innerX = halfWidth - radius
  const innerY = halfHeight - radius
  const halfStep = 0.5 / density
  for (let row = 0; row < canvas.height; row++) {
    const y = (row + 0.5) * height / canvas.height - halfHeight
    const signY = y < 0 ? -1 : 1
    const cornerY = Math.abs(y) - innerY
    for (let col = 0; col < canvas.width; col++) {
      const index = (row * canvas.width + col) * 4
      const x = (col + 0.5) * width / canvas.width - halfWidth
      const cornerX = Math.abs(x) - innerX
      image.data[index] = 128
      image.data[index + 1] = 128
      image.data[index + 3] = 255
      let distance: number
      if (cornerX > 0 && cornerY > 0) {
        distance = Math.hypot(cornerX, cornerY) - radius
      } else {
        distance = Math.max(cornerX, cornerY) - radius
      }
      if (distance >= halfStep) continue
      const coverage = clamp(0.5 - distance / (halfStep * 2), 0, 1)

      const depth = Math.max(0, -distance)

      if (depth >= bevel) continue

      let gradientX: number
      let gradientY: number
      if (cornerX > 0 && cornerY > 0) {
        const length = Math.hypot(cornerX, cornerY) || 1e-6
        gradientX = (cornerX / length) * (x < 0 ? -1 : 1)
        gradientY = (cornerY / length) * signY
      } else if (cornerX > cornerY) {
        gradientX = x < 0 ? -1 : 1
        gradientY = 0
      } else {
        gradientX = 0
        gradientY = signY
      }

      const at = depth * perUnit
      const low = at | 0
      const high = low >= lastSample ? lastSample : low + 1
      const blend = at - low

      const bend = magnitude[low] + (magnitude[high] - magnitude[low]) * blend
      const lateral = tangent[low] + (tangent[high] - tangent[low]) * blend
      const vertical = upward[low] + (upward[high] - upward[low]) * blend
      const reflectance = fresnel[low] + (fresnel[high] - fresnel[low]) * blend

      const normalX = lateral * gradientX
      const normalY = lateral * gradientY

      const facing = -normalY * profile.environment
      let shade = reflectance *
        (profile.rimLight +
          (facing > 0 ? facing : facing * profile.rimShadow))

      const lobe = normalX * keyHalf.x + normalY * keyHalf.y + vertical * keyHalf.z
      if (lobe > lobeFloor) {
        shade += lobe ** shininess * profile.specularStrength
      }
      const echo = normalX * echoHalf.x + normalY * echoHalf.y + vertical * echoHalf.z
      if (echo > lobeFloor && profile.backLight > 0) {
        shade += echo ** shininess * profile.specularStrength * profile.backLight
      }

      image.data[index] = toByte(127.5 + 127.5 * bend * gradientX * coverage / peak)
      image.data[index + 1] = toByte(127.5 + 127.5 * bend * gradientY * coverage / peak)
      light.data[index] = light.data[index + 1] = light.data[index + 2] = shade > 0 ? 255 : 0
      light.data[index + 3] = toByte(255 * Math.abs(shade) * coverage)
    }
  }

  context.putImageData(image, 0, 0)
  const map = canvas.toDataURL()
  context.putImageData(light, 0, 0)
  const texture = { map, light: canvas.toDataURL(), displacement: 2 * peak }
  const first = cache.keys().next().value
  if (cache.size >= 12 && first) cache.delete(first)
  cache.set(key, texture)

  return texture
}
