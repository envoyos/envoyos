/**
 * Monochrome symbols for the sign-in sheet.
 * @stability unstable
 * @since 0.0.1
 */
const outlines = {
  camera: "M3 8q0-2 2-2h2l2-3h6l2 3h2q2 0 2 2v10q0 2-2 2H5q-2 0-2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  key: "M20 4a6 6 0 0 0-10 6L3 17v4h4v-3h3v-2l3-3A6 6 0 0 0 20 4ZM16 7h1",
  shield: "M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8.5 11.5l2.5 2.5 5-5",
  laptop: "M4 17V6q0-1 1-1h14q1 0 1 1v11M2 17h20l-2 2H4Z",
  mail: "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM3 6l9 7 9-7",
  fingerprint:
    "M5 5a10 10 0 0 1 14 0M2 12a10 10 0 0 1 .6-3.4M21.4 8.6Q22 10 22 12v3M4 18q1-2 1-6a7 7 0 0 1 14 0q0 4-1 7M7 20q1.4-3 1.4-8a3.6 3.6 0 0 1 7.2 0q0 6-1.6 10M12 12q0 6-2 10",
  alert: "M12 7v6m0 3v.5M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0Z",
  right: "m9 5 7 7-7 7"
}

/** @internal */
export function AccountSymbol({ name, size = 18 }: { name: keyof typeof outlines; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={outlines[name]} />
    </svg>
  )
}
