/** The Tailwind utilities a post's media layout depends on: the browser tests run without Tailwind. */
export const MEDIA_GRID_CSS = `
.relative { position: relative; }
.absolute { position: absolute; }
.inset-0 { inset: 0; }
.grid { display: grid; }
.w-full { width: 100%; }
.size-full { width: 100%; height: 100%; }
.min-h-0 { min-height: 0; }
.overflow-hidden { overflow: hidden; }
.grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-rows-2 { grid-template-rows: repeat(2, minmax(0, 1fr)); }
.row-span-2 { grid-row: span 2 / span 2; }
`

/** A photo that needs no network: a flat colour of the given size. */
export const photoUrl = (width: number, height: number) =>
  `data:image/svg+xml,${
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#4dafff"/></svg>`
    )
  }`
