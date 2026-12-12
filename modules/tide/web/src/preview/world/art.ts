// The made-up world's pictures, drawn as SVG data URIs so they load offline and never touch X's servers: avatars from
// initials, banners and draft photos.

const svg = (width: number, height: number, body: string): string =>
  `data:image/svg+xml;utf8,${
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`
    )
  }`

const gradient = (id: string, hue: number) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 62%)"/><stop offset="1" stop-color="hsl(${
    (hue + 40) % 360
  } 65% 42%)"/></linearGradient></defs>`

/** A round-cropped avatar: initials on a colour of `hue`. */
export const avatarOf = (name: string, hue: number): string => {
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("")
  return svg(
    200,
    200,
    `${
      gradient("g", hue)
    }<rect width="200" height="200" fill="url(#g)"/><text x="100" y="100" dy=".35em" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="80" font-weight="600" fill="white">${initials}</text>`
  )
}

/** A profile banner of `hue`. */
export const bannerOf = (hue: number): string =>
  svg(
    1500,
    500,
    `${
      gradient("b", hue)
    }<rect width="1500" height="500" fill="url(#b)"/><circle cx="1200" cy="120" r="260" fill="white" fill-opacity=".12"/>`
  )

/** A post's photo: a scene of `hue` with a caption, at its size. */
export const photoOf = (caption: string, hue: number, width = 1200, height = 675): string =>
  svg(
    width,
    height,
    `${gradient("p", hue)}<rect width="${width}" height="${height}" fill="url(#p)"/><circle cx="${width * 0.75}" cy="${
      height * 0.3
    }" r="${height * 0.22}" fill="white" fill-opacity=".25"/><path d="M0 ${height * 0.78} Q ${width * 0.3} ${
      height * 0.55
    } ${width * 0.55} ${height * 0.75} T ${width} ${
      height * 0.7
    } V ${height} H 0 Z" fill="black" fill-opacity=".18"/><text x="${width * 0.06}" y="${
      height * 0.14
    }" font-family="Inter, system-ui, sans-serif" font-size="${
      Math.round(height * 0.07)
    }" font-weight="600" fill="white">${caption}</text>`
  )
