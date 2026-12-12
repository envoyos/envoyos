/** The few Tailwind utilities the calendar's geometry depends on: the browser tests run without Tailwind. */
export const LAYOUT_CSS = `
.relative { position: relative; }
.absolute { position: absolute; }
.fixed { position: fixed; }
.inset-0 { inset: 0; }
.inset-x-0 { left: 0; right: 0; }
.top-0 { top: 0; }
.left-0 { left: 0; }
.flex { display: flex; }
.grid { display: grid; }
.flex-col { flex-direction: column; }
.flex-row { flex-direction: row; }
.flex-1 { flex: 1 1 0%; }
.shrink-0 { flex-shrink: 0; }
.min-h-0 { min-height: 0; }
.min-w-0 { min-width: 0; }
.h-full { height: 100%; }
.h-11 { height: 44px; }
.h-14 { height: 56px; }
.w-64 { width: 256px; }
.overflow-hidden { overflow: hidden; }
.overflow-y-auto { overflow-y: auto; }
.pointer-events-none { pointer-events: none; }
`
