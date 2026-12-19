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

fn plasma(u: f32, angle: f32, x: f32, y: f32) -> vec4f {
  if (u < .032 || u > .31) { return vec4f(0.); }
  let r = 1. / u;
  let phase = fract(frame.diskTime / 12.);
  let density = mix(flow(angle, r, frame.diskTime), flow(angle, r, frame.diskTime + 6.), .5 + .5 * cos(phase * 2. * pi));
  let farSide = 1. - smoothstep(-.18, .04, y);
  let inner = mix(5.25, 3.29, smoothstep(-.16, .2, -y));
  let waist = exp(-pow(abs(y - .015) * 18., 2.));
  let outer = mix(23., 11.1, farSide) + waist * 2.2;
  let surface = smoothstep(inner, inner + 1.5, r) * (1. - smoothstep(.58 * outer, outer, r));
  let shift = sqrt(1. - 3. * u) / (1. + x * u * sqrt(u) * .98);
  let heat = pow(7. / r, 1.92) * pow(shift, 2.7);
  let orbit = angle + .22 * frame.diskTime;
  let filaments = textureSampleLevel(field, repeatNoise,
    vec2f(.124 + .004 * sin(orbit * 4.), log(r) * .47 + density * .002), .8).r;
  var strength = heat * exp(1.91 * density + (filaments - .5) * 1.78) * surface;
  let distanceFade = mix(1., .19, smoothstep(8., 16., r));
  let core = 1. - smoothstep(5., 14., r);
  strength *= distanceFade * (1. + core * .2);
  var tint = mix(vec3f(1., .39, .14), vec3f(1., .85, .91), smoothstep(.12, .93, heat + farSide * .63));
  let compression = .79 + .46 * farSide + 3.5 * waist;
  let foreground = smoothstep(-.04, .22, y) + .68 * smoothstep(9., 14., r);
  tint = mix(tint, vec3f(1., .39, .13), min(1., foreground) * smoothstep(6.7, 11., r));
  strength *= 1. - .91 * smoothstep(7., 10.7, r) * farSide;
  strength *= 1. - .56 * smoothstep(.09, .64, -y);
  tint = mix(tint, vec3f(1., .48, .2), .55 * smoothstep(7., 11., r));
  strength *= 1. - .66 * smoothstep(7., 10., r) * smoothstep(.026, .089, y) * (1. - smoothstep(.2, .4, y));
  return vec4f(tint * strength * compression * 1.42, surface);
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
  var x = b * dir.x;
  let front = plasma(u.x, angle, x, dir.y);
  let back = plasma(u.y, angle + pi, x, -dir.y);
  // Cool material along the near edge absorbs the underside of the disk.
  let height = p.y + .000047 * p.x * p.x;
  // The optically thick foreground hides the recessed inner edge. Follow the
  // projected tangent of each orbit, slowing the flow toward the cooler rim.
  let travel = p.x * .000034;
  let time = frame.diskTime;
  let fast = travel - time * .0037;
  let slow = travel - time * .0025;
  let blend = smoothstep(80., 246., height);
  let dust = smoothstep(66., 132., height) * (1. - smoothstep(157., 290., height));
  let wind = vec2f(fast, height * .00049);
  let eddy = textureSampleLevel(field, repeatNoise, wind * .39, 0.).rg * .006;
  let wisps = mix(textureSampleLevel(field, repeatNoise, wind + eddy, 0.).r,
    textureSampleLevel(field, repeatNoise, vec2f(slow, wind.y) + eddy, 0.).r, blend);
  let wispy = textureSampleLevel(field, repeatNoise, vec2f(slow * 1.53, height * .0011 + wisps * .004), .45).g;
  let small = textureSampleLevel(field, repeatNoise, wind * vec2f(5., 3.1) + .006 * vec2f(wispy, wisps), .45).a;
  let clumps = exp((wisps - .59) * 2.78 + (wispy - .52) * 2.29 + (small - .54) * 2.62);
  let foreground = front.rgb * mix(1., clumps, dust);
  var radiance = foreground + back.rgb * vec3f(.66, .56, .49) * (1. - front.a);
  radiance *= smoothstep(.2, .35, b);
  radiance *= 1. - .47 * smoothstep(7.8, 13., b);

  let edge = b - critical;
  let left = .56 - .44 * dir.x;
  var halo = exp(-abs(edge - 1.13) * .53) * (.12 + .82 * left * left);
  halo *= 1. - .85 * smoothstep(59., 200., p.y);
  let glare = exp(-length((p - vec2f(-440., 20.)) / vec2f(273., 148.)));
  // The ring and the surrounding scattered light respond to the same passing hot spots.
  let arc = atan2(-abs(dir.y), dir.x) + .22 * frame.diskTime;
  let pulse = cos(arc * 4.) * .10 + sin(arc * 7. + .3) * .09;
  var ring = exp(-abs(edge) * 28.) * (1.26 + 2.12 * left) * (1. - .72 * smoothstep(.1, .8, dir.y));
  ring *= 1. + pulse * 2.;
  radiance += vec3f(.94, .87, 1.) * (ring + (.39 - .32 * smoothstep(120., 310., p.y)) * exp(-abs(edge) * 3.3)) * (1. - front.a);
  let upper = 1. - smoothstep(-180., 95., p.y);
  let crest = p.y - 85. + .00009 * p.x * p.x - .047 * p.x;
  let seam = exp(-abs(crest) / 29.) * smoothstep(-62., -9., crest);
  let crossing = smoothstep(-316., -112., p.x);
  let lanes = textureSampleLevel(field, repeatNoise, vec2f(wind.x * 1.9, height * .00092 + small * .003), 0.).rgb;
  let striations = exp(dot(lanes - .49, vec3f(1.25, 1.75, 1.35)) + (wispy - .5) * 1.93);
  radiance += vec3f(1., .76, .56) * seam * crossing * (1.03 + .3 * striations);
  radiance += vec3f(1., .74, .57) * (1. - smoothstep(8., 61., abs(crest))) * smoothstep(-150., 15., p.x) * (.34 + .36 * lanes.r);
  radiance *= 1. - crossing * smoothstep(152., 206., height) * (1. - smoothstep(208., 299., height)) * .62;
  radiance += vec3f(.92, .85, 1.) * upper * (1.1 - .6 * left) * exp(-abs(edge - .65) * 1.15);
  radiance += vec3f(1., .96, .95) * upper * .13 * exp(-abs(edge - 2.35) * .41);
  let shine = exp(-abs(edge - 1.43) * 1.76) * (1. - .61 * dust);
  radiance += ivory * shine * (.39 + .84 * smoothstep(0., 1., dir.y));
  let inside = 1. - smoothstep(-1.25, .21, edge);
  radiance += vec3f(1., .73, .66) * .86 * dust * exp(-abs(p.x + 360.) / 149.) * frame.glow;
  radiance += ivory * (halo + glare * (1.44 - 1.35 * smoothstep(51., 150., p.y))) * (1. - inside * .84) * (.75 + frame.glow * .24);
  radiance += vec3f(.19,.16,.21) * exp(-abs(edge) * 1.14) * left * (1. - smoothstep(80., 254., p.y));
  radiance += vec3f(.085,.054,.037) * exp(-length((p - vec2f(-488., 357.)) / vec2f(550., 167.)));
  radiance *= 1. - .34 * exp(-length((p - vec2f(-616., -147.)) / vec2f(152., 118.)));
  let path = edge + pulse * .043;
  let filigree = textureSampleLevel(field, repeatNoise, vec2f(.013 * cos(arc), path * .058 + .0011 * sin(arc * 14.)), .5).b;
  let threads = exp((filigree - .6) * 3.);
  let outer = exp(-abs(path - 2.15) * 1.32) + .31 * exp(-abs(path - 3.82) * 1.37);
  radiance += ivory * outer * threads * (.29 + pulse * .61) * (1. - dust) * (1. - .69 * front.a) * (1. - .82 * smoothstep(2., 3., path) * (1. - upper));
  radiance += vec3f(1., .84, .77) * .77 * exp(-abs(path - .45) * 5.) * smoothstep(.04, .71, dir.x);
  radiance += vec3f(.097,.083,.081) * exp(-length((offset + vec2f(649., 288.)) / vec2f(340., 303.)));
  radiance *= 1. - .43 * inside * upper * (1. - left);
  radiance *= 1. - .75 * exp(-length((p - vec2f(-259., 114.)) / vec2f(149., 89.)));
  // The far surface pinches into a narrow bright line at grazing incidence.
  let grazing = exp(-abs(p.y + 29.) / 34.) * smoothstep(-85., -42., p.y) * smoothstep(470., 723., -p.x) * (1. - smoothstep(783., 1178., -p.x));
  radiance += vec3f(1., .86, .71) * grazing * (.4 + .61 * lanes.g);
  radiance += vec3f(.098, .081, .105) * exp(-abs(edge + 1.1) * 1.08) * left * (1. - smoothstep(0., 150., p.y));
  let underside = smoothstep(.51, .93, dir.y);
  let lowerArc = smoothstep(300., 420., p.y) * (1. - smoothstep(-112., 106., p.x));
  radiance += ivory * lowerArc * exp(-abs(edge - 1.74) * 2.65) * .76;
  radiance += vec3f(.85, .82, 1.) * exp(-abs(edge - 2.3) * 1.62) * upper * .21;
  radiance *= 1. - .25 * smoothstep(.08, .9, -dir.y) * inside;
  radiance += ivory * underside * .37 * exp(-abs(edge - 1.03) * 2.7);
  radiance *= 1. - .45 * underside * smoothstep(1.37, 2.4, edge);
  var color = vec3f(1.) - exp(-radiance);
  color += vec3f(.09, .076, .077) * exp(-length(offset / vec2f(886., 730.))) * (1. - inside);
  // A second, cooler layer in front of the hot inner disk.
  let belt = smoothstep(47., 104., height + small * 24.) * (1. - smoothstep(144., 282., height));
  let falloff = smoothstep(-1560., -798., p.x) * (1. - smoothstep(-515., -227., p.x));
  var opacity = belt * falloff * .53 * smoothstep(-1510., -633., p.x);
  opacity *= .18 + .82 * smoothstep(0., 370., abs(p.x + 435.));
  let streaks = vec3f(1., .55, .29) * (1. - exp(-.73 * clumps));
  color = mix(color, streaks, opacity);
  color += vec3f(1., .82, .66) * .49 * exp(-abs(p.y - 16.) / 30.) * falloff * (wispy + small * .57);
  color *= 1. - .44 * exp(-abs(p.y - 45.) / 21.) * falloff * smoothstep(520., 868., -p.x);
  color += vec3f(.34, .23, .195) * exp(-length((p - vec2f(-431., 114.)) / vec2f(166., 84.))) * (.36 + wisps);
  color *= 1. - .19 * smoothstep(.29, .73, dir.y) * exp(-abs(edge - .86) * 2.);
  color += vec3f(.44,.41,.46) * exp(-abs(edge - .96) * 1.4) * smoothstep(-.33,.12, dir.x) * smoothstep(210.,350.,p.y);
  color *= 1. - .39 * exp(-abs(p.x + 929.) / 217.) * exp(-abs(p.y - 34.) / 72.);
  color *= 1. - .35 * smoothstep(842., 1677., -p.x) * (1. - smoothstep(-218., 7., p.y));
  // Resolve the long taper where the near side overlaps the lensed back edge.
  let taper = exp(-abs(height - 67.) / 37.) * smoothstep(525., 865., -p.x) * (1. - smoothstep(1100., 1640., -p.x));
  color += vec3f(1., .67, .4) * taper * (.024 * striations + .006);
  let bands = smoothstep(15., 90., height) * (1. - smoothstep(130., 231., height));
  let contrast = smoothstep(.05, .62, 1. - glare);
  color *= 1. + bands * contrast * (.48 * (wispy + wisps - 1.) + .53 * (lanes.r - .5));
  color *= 1. - .17 * exp(-abs(height - 88.) / 20.) * smoothstep(455., 696., -p.x);
  color *= 1. - .38 * smoothstep(161., 221., p.y) * (1. - smoothstep(226., 311., p.y)) * smoothstep(-387., -195., p.x);
  let space = smoothstep(critical, critical + .45, b);
  color += vec3f(.09, .078, .076) * (1. - space) * (1. - smoothstep(80., 193., p.y)) + vec3f(.008);
  color += vec3f(1., .96, .9) * stars(screen - offset / max(.001, length(offset)) * 68000. / max(length(offset), 360.) + vec2f(frame.starTime * .69, 0.)) * space * (1. - front.a);
  color += frame.glow * ivory * .13 * exp(-length(screen - frame.moonPosition - vec2f(18., 0.)) / 5.);
  color *= vec3f(1.014, .968, .94);
  color *= 1. - .31 * inside * exp(-length((p - vec2f(-99., 118.)) / vec2f(214., 106.)));
  color *= 1. - .14 * smoothstep(-60., 70., p.y) * inside * smoothstep(-200., 20., p.x);
  color += vec3f((hash(view.clip.xy) - .5) * (.02 + .056 * color.r));
  return vec4f(color, 1.);
}
`
