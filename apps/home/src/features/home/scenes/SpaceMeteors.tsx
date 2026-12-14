/**
 * A radiant above the right horizon sends fragments through the upper atmosphere.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

/** @internal */
export function SpaceMeteors() {
  return (
    <g data-layer="Meteors">
      <defs>
        <linearGradient id="space-entry">
          <stop stopColor="#fff" />
          <stop offset=".08" stopColor="#fffce6" />
          <stop offset=".25" stopColor="#99dfff" stopOpacity=".82" />
          <stop offset="1" stopColor="#8284ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[
        [794, -52, 1.05, .65],
        [814, -35, .54, .31],
        [1630, 264, .94, 15.8],
        [1520, 257, .42, 15.65],
        [510, 128, .62, 12.2],
        [1260, -38, .72, 9.15],
        [591, 35, .73, 5.1],
        [668, 44, .31, 4.91],
        [1542, -32, .58, 2.85]
      ].map(([x, y, size, phase]) => {
        const begin = "-" + phase + "s"
        return (
          <g key={x} transform={"translate(" + x + " " + y + ") rotate(-26) scale(" + size + ")"}>
            <g opacity="0">
              <Motion
                as="animate"
                layer="Meteors"
                attributeName="opacity"
                values="0;1;.97;0;0"
                keyTimes="0;.012;.033;.062;1"
                dur="19s"
                begin={begin}
                repeatCount="indefinite"
              />
              <Motion
                as="animateTransform"
                layer="Meteors"
                attributeName="transform"
                type="translate"
                values="0 0;-580 0;-580 0"
                keyTimes="0;.062;1"
                dur="19s"
                begin={begin}
                repeatCount="indefinite"
              />
              <path fill="url(#space-entry)" opacity=".42" d="M-3 0Q0-9 210 0Q0 9-3 0" />
              <path fill="url(#space-entry)" d="M0-2L228 0L0 2Z" />
              <circle r="22" fill="url(#space-star)" />
              <ellipse rx="5" ry="2" fill="#fffff5" />
              <g>
                <Motion
                  as="animateTransform"
                  layer="Meteors"
                  attributeName="transform"
                  type="translate"
                  values="3 0;44 7;44 7"
                  keyTimes="0;.061;1"
                  dur="19s"
                  begin={begin}
                  repeatCount="indefinite"
                />
                <path d="M0 0L23 1L0 2ZM8-11L31-12L8-10Z" fill="url(#space-entry)" />
              </g>
            </g>
          </g>
        )
      })}
    </g>
  )
}
