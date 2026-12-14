/**
 * A survey craft approaching the communications relay.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

/** @internal */
export function SpaceExplorer() {
  return (
    <g data-layer="Explorer">
      <defs>
        <linearGradient id="space-plume">
          <stop stopColor="#3274ff" stopOpacity="0" />
          <stop offset=".67" stopColor="#35c9ff" stopOpacity=".65" />
          <stop offset="1" stopColor="#eeffff" />
        </linearGradient>
        <g id="space-thruster">
          <g>
            <Motion
              layer="Explorer"
              as="animateTransform"
              attributeName="transform"
              type="scale"
              values=".65 .92;1 1;.83 .88;1 1;.78 .8;.65 .92"
              dur="1.1s"
              repeatCount="indefinite"
            />
            <path d="M-90 0Q-20 1 0 4V-4Q-20-1-90 0" fill="url(#space-plume)" />
            <path d="M-44 0L0-1.8V1.8Z" fill="url(#space-plume)" />
          </g>
          <path fill="#141533" d="M0-4L12-6L12 6L0 4Z" />
          <rect fill="#dfffff" y="-3.5" x="-.7" width="2" height="7" />
          <circle r="12" fill="url(#space-star)" />
        </g>
      </defs>
      <g>
        <Motion
          layer="Explorer"
          as="animateMotion"
          values="0,0;88,-12;112,1;26,11;0,0"
          keyTimes="0;.34;.5;.84;1"
          dur="47s"
          calcMode="spline"
          keySplines=".42 0 .58 1;.42 0 .58 1;.42 0 .58 1;.42 0 .58 1"
          repeatCount="indefinite"
        />
        <g transform="translate(633 626) scale(.86)">
          <g>
            <Motion
              layer="Explorer"
              as="animateTransform"
              attributeName="transform"
              type="rotate"
              values="-12;-4;-7;-12"
              dur="13s"
              repeatCount="indefinite"
            />
            <path d="M-20-4L-51-27L-40-27L25-3Z" fill="#293263" />
            <path d="M-48-26L-41-26L-10-14L-7-9Z" fill="#d58781" />
            <use href="#space-thruster" transform="translate(-44 -6) scale(.92)" />
            <path fill="#ffe6ad" d="M-40-11L-19-14L-3-8L20-6L52 2L32 6L-38 5Z" />
            <path fill="#191b41" d="M-40-6L-17-8L6-6L52 2L31 9L-20 10L-40 3Z" />
            <path fill="#737499" d="M-16-8L-1-10L23-6L45 0L4 1Z" />
            <path fill="#ffe6b9" d="M-1-9L9-14L18-14L32-3L20-4Z" />
            <path fill="#181d39" d="M0-8L12-13L19-12L29-4L21-3Z" />
            <path fill="#80e2fd" d="M5-8L12-12L16-7Z M15-12L19-12L24-7L18-7Z" />
            <path fill="#d78b83" d="M-29-8L17 0L-34-2Z" />
            <path fill="#25244b" d="M-12-1L21-1L-58 20H-70Z" />
            <path fill="#b87b88" d="M-10-2L8-1L-68 18Z" />
            <path fill="#161733" d="M-30 7L-56 28L-45 28L14 6Z" />
            <path fill="#ffe7ab" d="M-36 4L-11 2L21 6L-31 15Z" />
            <path fill="#353457" d="M-36 6L-10 4L19 6L-31 15Z" />
            <path fill="#f26449" d="M-19 3L-12 3L-17 11L-23 12Z" />
            <use href="#space-thruster" transform="translate(-44 10)" />
            <circle cx="-67" cy="19" r="1.4" fill="#feeec7" />
            <circle cx="-67" cy="19" r="10" fill="url(#space-sun)">
              <Motion
                layer="Explorer"
                as="animate"
                attributeName="opacity"
                values=".12;.12;1;.12"
                keyTimes="0;.88;.93;1"
                dur="2.4s"
                repeatCount="indefinite"
              />
            </circle>
          </g>
        </g>
      </g>
    </g>
  )
}
