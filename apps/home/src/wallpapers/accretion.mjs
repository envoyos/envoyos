/**
 * Trace the direct and lensed images of a thin rotating disk.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export const sky = `
struct Frame {
  projection: mat4x4f,
  model: array<mat4x4f, 2>,
  moonPosition: vec2f,
  diskTime: f32,
  starTime: f32,
  glow: f32
}

struct View {
  @builtin(position) clip: vec4f,
  @location(0) point: vec3f,
  @location(1) normal: vec3f,
  @location(2) @interpolate(flat) body: u32
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var rays: texture_2d<f32>;
@group(0) @binding(2) var clampRay: sampler;
@group(0) @binding(3) var field: texture_2d<f32>;
@group(0) @binding(4) var repeatNoise: sampler;

@vertex
fn project(@location(0) normal: vec3f, @builtin(instance_index) body: u32) -> View {
  let point = frame.model[body] * vec4f(normal, 1.);
  let clip = frame.projection * point;
  return View(vec4f(clip.xy, .5 * (clip.z + clip.w), clip.w), point.xyz, normal, body);
}

fn moonlight(normal: vec3f) -> vec4f {
  let n = normalize(normal);
  let light = max(0., dot(n, normalize(vec3f(.49, .09, -.95))));
  let rim = pow(1. - max(n.z, 0.), 3.) * max(0., n.x);
  let silver = vec3f(1., .86, .73) * (light * 1.4 + rim * (.45 + frame.glow));
  return vec4f(vec3f(.016, .014, .018) + silver, 1.);
}

const pi = 3.14159265;
const critical = 5.19615242;
const ivory = vec3f(1., .89, .84);

fn hash(p: vec2f) -> f32 {
  var q = fract(p.xyx * vec3f(.1031, .1030, .0973));
  q += vec3f(dot(q, q.yzx + 33.33));
  return fract((q.x + q.y) * q.z);
}

fn stars(p: vec2f) -> f32 {
  let cell = floor(p / 39.);
  let seed = textureSampleLevel(field, repeatNoise, (cell + .5) / 512., 0.).rgb;
  let d = (p - cell * 39.) - (seed.xy * 33. + 3.);
  let power = pow(seed.z, 11.) * (.73 + .23 * sin(71. * seed.x + frame.starTime));
  return power * (.32 * exp(-dot(d,d)*1.85) + .035 * exp(-dot(d,d)*.13));
}

fn flow(angle: f32, radius: f32, time: f32) -> f32 {
  // Keplerian shear winds the filaments. Blend overlapping lifetimes to limit stretching.
  let omega = 4.25 * inverseSqrt(radius * radius * radius);
  let age = fract(time / 12.);
  var uv = vec2f(angle / (2. * pi) + omega * (age - .5) * 12. / (2. * pi), log(radius));
  uv.x += uv.y * .17 + floor(time / 12.) * .317;
  let warp = textureSampleLevel(field, repeatNoise, vec2f(sin(uv.x * 2. * pi) * .023, uv.y * .076 + .02 * cos(uv.x * 2. * pi)), 0.).rg - .5;
  uv.y += .011 * warp.x + .008 * warp.y;
  let knots = textureSampleLevel(field, repeatNoise, vec2f(cos(uv.x * 2. * pi) * .045, .067 * uv.y + .025 * sin(uv.x * 2. * pi)), 0.).r;
  // Sample along the orbit, with longer eddies where gas crosses the frame fastest.
  let orbital = sin(uv.x * 2. * pi) * .05;
  let large = textureSampleLevel(field, repeatNoise, vec2f(orbital, uv.y * .27), 0.);
  let fine = textureSampleLevel(field, repeatNoise, vec2f(uv.x, uv.y * .64), .61);
  let threads = textureSampleLevel(field, repeatNoise, vec2f(uv.x + uv.y * .04, uv.y * 1.08), .67).r;
  return (knots - .5) * .69 + dot(large.rg - .5, vec2f(.78, .54)) + (fine.b - .5) * .77 + (threads - .5) * .71;
}

@group(0) @binding(5) var emission: texture_2d<f32>;

fn radiance(screen: vec2f) -> vec3f {
  return textureSampleLevel(emission, clampRay, .5 + screen / vec2f(1920., 1080.), 0.).rgb;
}

// The reference includes a moon. Reconstruct the sky behind it so the mesh
// can travel independently without revealing a second silhouette.
fn background(screen: vec2f) -> vec3f {
  let color = radiance(screen);
  let local = screen + vec2f(127., 156.);
  if (dot(local, local) > 900.) { return color; }
  let above = radiance(vec2f(screen.x, -186.));
  let below = radiance(vec2f(screen.x, -126.));
  return mix(mix(above, below, .5 + local.y / 60.), color, smoothstep(21., 29., length(local)));
}

fn rotate(p: vec2f, angle: f32) -> vec2f {
  let c = cos(angle);
  let s = sin(angle);
  return mat2x2f(c, s, -s, c) * p;
}

// Backtrace the foreground on a foreshortened orbit. Above and below
// it we see the far disk wrapped around the shadow with opposite parity.
fn trace(p: vec2f, age: f32, front: f32, turn: f32) -> vec3f {
  let scale = vec2f(1., .13);
  let plane = p / scale;
  let r = max(520., length(plane));
  let speed = .086 * pow(810. / r, 1.5);
  let direct = rotate(plane, speed * age) * scale;
  let lensed = rotate(p, turn * age);
  let source = mix(lensed, direct, front);
  return radiance(vec2f(728., -155.) + mat2x2f(.951057, -.309017, .309017, .951057) * source);
}

fn plasma(u: f32, angle: f32) -> f32 {
  if (u < .032 || u > .3) { return 0.; }
  let radius = 1. / u;
  let age = fract(frame.diskTime / 12.);
  let gas = mix(flow(angle, radius, frame.diskTime), flow(angle, radius, frame.diskTime + 6.),
    .5 + .5 * cos(age * 2. * pi));
  return gas * smoothstep(.032, .06, u) * (1. - smoothstep(.24, .3, u));
}
@fragment
fn expose(view: View) -> @location(0) vec4f {
  if (view.body == 1u) { return moonlight(view.normal); }

  let screen = vec2f(1., -1.) * view.point.xy / -view.point.z * (540. * frame.projection[1][1]);
  let offset = screen - vec2f(728., -155.);
  // Roll by 18 degrees about the shadow, then intersect the inclined disk
  // in each ray's orbital plane. The second crossing sees the opposite face.
  let p = mat2x2f(.951057, .309017, -.309017, .951057) * offset;
  let b = length(p) * critical / 360.;
  let dir = p / max(.001, length(p));
  let phi = atan2(.204, dir.y * .97897);
  let size = vec2f(textureDimensions(rays));
  let lookup = (vec2f(b / 32., phi / pi) * (size - 1.) + .5) / size;
  let u = textureSampleLevel(rays, clampRay, lookup, 0.).rg;
  let angle = atan2(cos(phi) / .97897, dir.x * sin(phi));
  let r = length(p);
  let arc = 1. - smoothstep(520., 802., r);
  let height = p.y + .000047 * p.x * p.x;
  let near = smoothstep(32., 82., height) * (1. - smoothstep(180., 300., height));
  let belt = 1. - smoothstep(111., 216., abs(height - 93.));
  let front = mix(belt, near, arc);
  let ring = smoothstep(356., 373., r) * arc;
  let theDisk = max(ring, belt * smoothstep(-1570., -1020., p.x));
  let original = background(screen);
  var color = original;
  if (theDisk > .001) {
    // Two short, overlapping exposures keep the reference's thin waist in
    // place. Each annulus changes phase separately to avoid a global beat.
    let time = frame.diskTime;
    let turn = mix(.105, -.078, smoothstep(10., 205., p.y)) * arc * pow(413. / max(r, 330.), 1.5);
    let period = 1.23;
    let lane = mix(r, height, front);
    // Bounded offsets prevent shear from growing over a long session.
    let shift = .34 * sin(lane * .027) * sin(time * .68) + .18 * sin(lane * .078) * sin(time * 1.07);
    let phase = fract(time / period + .5 + shift);
    let first = trace(p, (phase - .5) * period, front, turn);
    let second = trace(p, (fract(phase + .5) - .5) * period, front, turn);
    let moving = mix(first, second, .5 + .5 * cos(phase * 2. * pi));
    let weight = theDisk * smoothstep(.045, .26, original.r) * (1. - smoothstep(.77, .99, original.b) * .74);
    color = mix(original, moving, .89 * weight);

    // The ray table supplies separate orbital speeds on the two faces.
    // Modulate existing emission so the two images never add a broad halo.
    let primary = plasma(u.x, angle);
    let secondary = plasma(u.y, angle + pi);
    let gas = mix(primary, secondary, (1. - front) * smoothstep(93., 240., p.y));
    let stream = vec2f((p.x - time * 69.) * .000051, height * .00105);
    let wisps = textureSampleLevel(field, repeatNoise, stream, .33).rg - .5;
    let azimuth = atan2(p.y, p.x) + time * select(.096, -.073, p.y > 116.);
    let fine = textureSampleLevel(field, repeatNoise, vec2f(azimuth / (2. * pi), r * .0032), .6).b - .5;
    let variation = gas * .43 + front * dot(wisps, vec2f(.33, .26)) + ring * (1. - front) * fine * .42;
    color += color * (1. - color) * variation * weight;
    color += (frame.glow - .85) * .13 * weight * ivory;
  }
  let space = smoothstep(critical, critical + .45, b);
  let skyPoint = screen - dir * 68000. / max(r, 360.) + vec2f(frame.starTime * .69, 0.);
  color += ivory * stars(skyPoint) * space * (1. - theDisk) * .54;
  color += frame.glow * ivory * .13 * exp(-length(screen - frame.moonPosition - vec2f(18., 0.)) / 5.);
  color += (hash(view.clip.xy) - .5) * .008;
  return vec4f(color, 1.);
}
`
