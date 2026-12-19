/**
 * Ray intersections with the Earth and a higher cloud shell. The satellite
 * composites supply surface detail. Illumination and weather evolve in WGSL.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export const earth = `
struct Frame {
  size: vec2f,
  orbit: f32,
  sun: f32,
  wind: f32,
  storm: f32,
  stars: f32
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var cities: texture_2d_array<f32>;
@group(0) @binding(2) var clouds: texture_2d<f32>;
@group(0) @binding(3) var linear: sampler;

@vertex
fn sky(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(2. * p - 1., 0., 1.);
}

fn hash(p: vec2f) -> f32 {
  var v = fract(p.xyx * vec3f(.1031, .1030, .0973));
  v += vec3f(dot(v, v.yzx + 33.33));
  return fract((v.x + v.y) * v.z);
}

fn stars(p: vec2f, scale: f32) -> vec3f {
  let cell = floor(p / scale);
  let h = hash(cell);
  let center = vec2f(hash(cell + 83.), hash(cell - 3.)) * (scale - 4.) + 2.;
  let d = length(p - cell * scale - center);
  let color = mix(vec3f(.59, .76, 1.), vec3f(1., .84, .67), hash(cell + 21.));
  return color * pow(h, 8.) * (exp(-d*d * 1.23) + .087 * exp(-d * .52));
}

const eye = 1.115;
const radius = 2.45;
const focal = radius * sqrt(eye * eye - 1.);

// Intersect a perspective ray with a sphere in Earth radii. The positive
// discriminant gives the near surface up to the exact tangent at the limb.
fn coordinates(ray: vec3f, shell: f32, latitude: f32, longitude: f32) -> vec2f {
  let f = eye * ray.z;
  let distance = f - sqrt(max(0., f*f - eye*eye + shell*shell));
  let n = (vec3f(0., 0., eye) + vec3f(1., 1., -1.) * ray * distance) / shell;
  let sn = sin(latitude);
  let cs = cos(latitude);
  let lon = atan2(n.x, n.z * cs - n.y * sn);
  let lat = asin(n.y * cs + n.z * sn);
  return degrees(vec2f(lon, lat)) + vec2f(longitude, 0.);
}

fn city(uv: vec2f) -> vec3f {
  let east = i32(uv.x >= .5);
  return textureSampleLevel(cities, linear, vec2f(2. * uv.x - f32(east), uv.y), east, 0.).rgb;
}

fn weather(uv: vec2f) -> f32 {
  return textureSampleLevel(clouds, linear, uv, 0.).r;
}

// A storm lights its surrounding cloud bank in two or three short pulses.
fn lightning(geo: vec2f, density: f32) -> vec3f {
  if (frame.storm < 0.) { return vec3f(0.); }
  let period = (frame.storm + 8.2) / 13.;
  let age = fract(period) * 13.;
  if (age > .95) { return vec3f(0.); }

  let id = vec2f(floor(period), 19.);
  let source = vec2f(4. + 17. * hash(id), 40. + 6. * hash(id + 52.));
  let d = length((geo - source) * vec2f(.71, 1.));
  let pulse = exp(-age * 10.) + .78 * exp(-abs(age - .23) * 18.) + .28 * exp(-abs(age - .48) * 11.);
  return vec3f(.48, .69, 1.) * pulse * (.3 + density) * (exp(-d*5.) + .36 * exp(-d * 1.65));
}

fn surface(ray: vec3f, height: f32, sunDistance: f32, rise: f32) -> vec3f {
  let latitude = radians(26.6 + 1.2 * sin(frame.orbit * .014));
  let longitude = 15. + 5.5 * sin(frame.orbit * .019);
  let ground = coordinates(ray, 1., latitude, longitude);
  let high = coordinates(ray, 1.0015, latitude, longitude);

  // The 500 m Black Marble tiles cover 20°W to 36°E and 33°N to 57°N.
  let uv = (ground - vec2f(-20., 57.)) / vec2f(56., -24.);
  let base = city(uv);
  let radiance = max(0., base.r - .45 * base.b - .033);
  // Keep the street pattern fixed to the ground as the camera crosses a city.
  let district = ground * vec2f(51., 69.);
  let pattern = vec2f(sin(district.x + .32 * district.y), cos(district.y - .37 * district.x));
  let block = ground * vec2f(576., 762.) + pattern * 1.45;
  let lamps = hash(floor(block));
  let local = fract(block) - .18 - vec2f(hash(floor(block) + 7.), hash(floor(block) - 9.)) * .64;
  let window = exp(-dot(local, local) * 19.);
  let detail = smoothstep(1550., 3900., frame.size.x) * (.25 + .75 * smoothstep(.06, .32, height));
  let lights = radiance * mix(1., .39 + lamps * lamps * window * 4.3 + .25 * hash(floor(block * .51)) + .23 * pow(abs(pattern.x * pattern.y), 3.), detail);
  let street = vec3f(1., .39, .075) * lights * 3.55 + vec3f(.92, .71, .48) * lights * lights * 4.;
  let spread = vec2f(.00038, .00091);
  let neighbors = city(uv + spread).r
    + city(uv - spread).r
    + city(uv + spread * vec2f(1., -1.)).r
    + city(uv + spread * vec2f(-1., 1.)).r;
  let bloom = vec3f(1., .43, .12) * max(0., neighbors - .255) * .112;

  // Two decks of MODIS marine clouds intersect the view at different heights.
  // The red channel separates water from cloud without the blue ocean haze.
  let drift = vec2f(.51 * sin(frame.wind * .026), .23 * sin(frame.wind * .029));
  let air = (high - drift - vec2f(-9., 52.)) / vec2f(36., -18.);
  let low = (coordinates(ray, 1.00042, latitude, longitude) - vec2f(-9., 52.) - drift * .47) / vec2f(36., -18.);
  let s = vec2f(.00041, -.00136);
  // Project a second sample through the top of the deck. Deep clouds
  // obscure the lower layer and cast a longer shadow near the terminator.
  let depth = (high - ground) / vec2f(36., -18.);
  let summit = weather(air - depth * .27);
  let vapor = weather(air - depth * (.29 - summit * .34));
  let fineUV = .07 + abs(fract(low * vec2f(3.1, 3.8) + drift * .035) - .5) * 1.76;
  let fine = weather(fineUV);
  let cells = weather(air * .74 + .18);
  let upper = smoothstep(.16, .96, vapor);
  let lower = smoothstep(.14, .84, weather(low) * .63 + fine * .21 + cells * .16);
  let cover = min(1., upper * .67 + lower * .59);
  let relief = vapor - weather(air + s);
  let rim = max(0., .39 + .48 * relief + .28 * (fine - weather(fineUV + s)) + .35 * (vapor - weather(air + 3. * s)));
  let shade = vec3f(.004, .013, .026) + vec3f(.32, .61, 1.) * base.b * .24;
  let twilight = exp(-sunDistance * 2.65) * rise;
  let scattering = vec3f(.032, .19, .52) + twilight * vec3f(1.53, .48, .035);
  let overhead = vec3f(.16, .27, .405) + scattering * exp(-height * 6.);
  let occlusion = .47 * weather(low + s * 3.) + .31 * weather(low + s * 8.) + .22 * weather(low + s * 16.);
  let shadow = 1. - .86 * occlusion;
  let peaks = max(0., vapor - summit) * upper;
  let silver = overhead * (upper * rim + lower * (.29 + .5 * fine) * shadow + peaks * .35);
  let veil = vec3f(.5, .65, .82) * (twilight + .11) * peaks * exp(-height * 2.8);
  let scattered = bloom * (1.2 + .82 * cover) + street * exp(-cover * 1.62);
  let night = shade + scattered + silver + veil + lightning(high, cover);
  let haze = exp(-sqrt(height) * 5.9);
  return mix(night, scattering * 1.34, haze) * smoothstep(0., .012, height);
}

@fragment
fn dawn(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let screen = position.xy / frame.size * vec2f(16./9., 1.);
  let center = vec2f(1.36 + .028 * sin(frame.orbit * .022), 2.77 + .015 * sin(frame.orbit * .017));
  let p = (screen - center) * vec2f(1., -1.);
  let height = length(p) - radius;
  let phase = frame.sun * .028;
  let rise = .54 + .46 * sin(phase + .47);
  let angle = -.104 + .065 * sin(phase * .63);
  let sun = vec2f(sin(angle), cos(angle)) * (radius + .032 * rise - .02);
  let delta = p - sun;
  let d = length(delta);
  let distance = abs(delta.x);
  let clear = smoothstep(-.003, .006, height);
  var color: vec3f;
  if (height < 0.) {
    color = surface(normalize(vec3f(p, focal)), -height, distance, rise);
  } else {
    let field = screen * 1080. + vec2f(7., -2.) * sin(frame.stars * .022);
    color = vec3f(.002, .005, .014) + stars(field, 17.) * .21 + stars(field, 45.) * .5;
    color += vec3f(.015, .063, .16) * exp(-height * 9.);
  }

  // Long optical paths at grazing angles separate the amber and blue layers.
  let blue = vec3f(.047, .43, 1.) * (1. + rise * exp(-distance * 3.));
  let flame = vec3f(1., .26, .034) * rise * exp(-distance * 3.8);
  color += blue * (.78 * exp(-abs(height - .01) * 78.) + .24 * exp(-abs(height - .015) * 23.));
  color += flame * (3.9 * exp(-abs(height - .003) * 180.) + 1.27 * exp(-abs(height) * 39.));
  color += vec3f(.27, .6, .97) * exp(-abs(height - .002) * 370.);

  let core = 1. - smoothstep(.012, .014, d);
  let glow = 6. * exp(-d * 42.) + 1.9 * exp(-d * 11.) + .45 * exp(-d * 3.8);
  let flare = exp(-abs(delta.y) * 540.) * exp(-distance * 5.);
  color += vec3f(1., .51, .19) * (core * 10. * clear + rise * (glow * (.52 + .48 * clear) + flare));
  color += vec3f(1., .91, .74) * rise * exp(-d * 28.) * 3. * smoothstep(.08, .55, rise);

  let axis = atan2(delta.y, delta.x);
  let rays = pow(abs(cos(axis * 6.)), 64.) + .2 * pow(abs(cos(axis * 29.)), 6.);
  color += vec3f(1., .72, .39) * rays * rise * .13 * exp(-d * 12.);
  color += vec3f(.018, .081, .112) * exp(-abs(height - .044) * 166.) * (1. - rise * .74);
  let film = 1. - exp(-max(vec3f(0.), color));
  let grain = (hash(position.xy) - .5) * .009;
  return vec4f(film + grain, 1.);
}
`
