import { Motion } from "./Motion.tsx"

// The valley rim clips the sun and its high cloud wisps, so the light sets behind the ridge.
const valley =
  "M324 306H592V402L559 414 547 425 530 428 519 435 483 444 474 450 461 454 448 460 434 456 420 448 400 446 379 435 343 444 324 431Z"

/** @internal */
export function Sunset() {
  return (
    <g data-layer="Sunset">
      <defs>
        <clipPath id="alpine-valley">
          <path d={valley} />
        </clipPath>
        <radialGradient id="alpine-sky" cx="50%" cy="65%" r="51%">
          <stop stopColor="#ffd27a" />
          <stop offset=".54" stopColor="#ffc178" />
          <stop offset="1" stopColor="#ffad79" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="alpine-light">
          <stop stopColor="#fff6a9" stopOpacity=".92" />
          <stop offset=".36" stopColor="#ffbb51" stopOpacity=".54" />
          <stop offset="1" stopColor="#ff9064" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="alpine-evening" x2="0" y2="1">
          <stop stopColor="#181452" />
          <stop offset=".44" stopColor="#ab4b90" />
          <stop offset=".72" stopColor="#4e286d" />
          <stop offset="1" stopColor="#120d3d" />
        </linearGradient>
      </defs>
      <g clipPath="url(#alpine-valley)">
        <rect x="337" y="329" width="224" height="174" fill="url(#alpine-sky)" />
        <g transform="translate(448 435)">
          <Motion
            layer="Sunset"
            as="animateTransform"
            attributeName="transform"
            type="translate"
            values="448 435;456 475;461 490;438 399;448 435"
            keyTimes="0;.32;.48;.78;1"
            dur="118s"
            repeatCount="indefinite"
          />
          <circle r="130" fill="url(#alpine-light)" />
          <path
            d="M-10-37H10v2h7v4h6v4h4v4h4v6h4v7h2v20h-2v7h-4v6h-4v4h-4v4h-6v4h-7v2h-20v-2h-7v-4h-6v-4h-4v-4h-4v-6h-4v-7h-2v-20h2v-7h4v-6h4v-4h4v-4h6v-4h7Z"
            fill="#fff3b2"
          >
            <Motion
              layer="Sunset"
              as="animate"
              attributeName="fill"
              values="#fff2a1;#ffae75;#ffa571;#fffad5;#fff2a1"
              keyTimes="0;.32;.48;.78;1"
              dur="118s"
              repeatCount="indefinite"
            />
          </path>
        </g>
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(350 ${389 + i * 23})`}>
            <path fill="#feac73" opacity=".76" d="M0 0h30v-2h19v2h17v3H21v1H9v-2H0Zm85-2h27v2H85Zm47 2h20v2h-20Z">
              <Motion
                layer="Sunset"
                as="animateTransform"
                attributeName="transform"
                type="translate"
                values="-175 0;242 0"
                dur={54 + i * 8 + "s"}
                begin={-24 - i * 9 + "s"}
                repeatCount="indefinite"
              />
            </path>
          </g>
        ))}
      </g>
      <rect width="1672" height="941" fill="url(#alpine-evening)" opacity="0">
        <Motion
          layer="Sunset"
          as="animate"
          attributeName="opacity"
          values="0;.12;.48;.49;.09;0;0"
          keyTimes="0;.15;.31;.47;.63;.78;1"
          dur="118s"
          repeatCount="indefinite"
        />
      </rect>
      <g opacity="0">
        <Motion
          layer="Sunset"
          as="animate"
          attributeName="opacity"
          values="0;0;.92;.9;0;0"
          keyTimes="0;.22;.35;.46;.64;1"
          dur="118s"
          repeatCount="indefinite"
        />
        {Array.from({ length: 64 }, (_, i) => (
          <rect
            key={i}
            x={354 + i * 337 % 781}
            y={5 + i * 53 % 130}
            width={i % 3 === 0 ? 3 : 2}
            height="2"
            opacity={.42 + i % 4 * .14}
            fill="#ffefd9"
          />
        ))}
      </g>
    </g>
  )
}

/** @internal */
export function Trout() {
  return (
    <g data-layer="Trout">
      {[[798, 789, 8], [1190, 833, 17], [624, 720, 1]].map(([x, y, offset]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g opacity="0">
            <Motion
              layer="Trout"
              as="animate"
              attributeName="opacity"
              values="0;1;1;0;0"
              keyTimes="0;.003;.033;.036;1"
              begin={-offset + "s"}
              dur="24s"
              repeatCount="indefinite"
            />
            <Motion
              layer="Trout"
              as="animateMotion"
              path="M-44 0Q-5 -68 44 0L44 0"
              rotate="auto"
              keyPoints="0;1;1"
              keyTimes="0;.036;1"
              calcMode="linear"
              begin={-offset + "s"}
              dur="24s"
              repeatCount="indefinite"
            />
            <path fill="#2c2755" d="M-10-5l5 3h3v-2h7v2h4v4H5v2h-8V2h-3l-4 3Z" />
            <path fill="#ffc492" d="M-4 1h11v2H-4ZM4-2h2v2H4Z" />
          </g>
          {[-44, 44].map((z) => (
            <g key={z} transform={`translate(${z} 0)`}>
              <g opacity="0">
                <Motion
                  layer="Trout"
                  as="animate"
                  attributeName="opacity"
                  values="0;.94;.5;0;0"
                  keyTimes="0;.004;.04;.114;1"
                  dur="24s"
                  begin={-offset + (z > 0 ? .83 : 0) + "s"}
                  repeatCount="indefinite"
                />
                <path d="M-16-1h8v2h-8ZM8-1h8v2H8ZM-9 2H9v2H-9ZM-7-3H7v1H-7Z" fill="#ffdfb7">
                  <Motion
                    layer="Trout"
                    as="animateTransform"
                    attributeName="transform"
                    type="scale"
                    values=".12 .1;3.3 2;3.3 2"
                    keyTimes="0;.114;1"
                    dur="24s"
                    begin={-offset + (z > 0 ? .83 : 0) + "s"}
                    repeatCount="indefinite"
                  />
                </path>
                {[-1, 1].map((sign) => (
                  <path key={sign} fill="#fff1c6" d="M0 0h3v3H0ZM5-3h2v2H5Z">
                    <Motion
                      layer="Trout"
                      as="animateMotion"
                      path={`M0 0Q${sign * 9} -30 ${sign * 17} 0`}
                      keyPoints="0;1;1"
                      keyTimes="0;.023;1"
                      calcMode="linear"
                      dur="24s"
                      begin={-offset + (z > 0 ? .83 : 0) + "s"}
                      repeatCount="indefinite"
                    />
                    <Motion
                      layer="Trout"
                      as="animate"
                      attributeName="opacity"
                      values="1;1;0;0"
                      keyTimes="0;.021;.023;1"
                      dur="24s"
                      begin={-offset + (z > 0 ? .83 : 0) + "s"}
                      repeatCount="indefinite"
                    />
                  </path>
                ))}
              </g>
            </g>
          ))}
        </g>
      ))}
    </g>
  )
}
