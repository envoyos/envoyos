/**
 * Penumbra, seen from its innermost moon. All distances are in planet coordinates.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

function CloudBands() {
  const colors = [
    "#ffd185",
    "#ce7458",
    "#ffb679",
    "#fcaf79",
    "#fff4cd",
    "#a3575d",
    "#f79067",
    "#974858",
    "#ff9765",
    "#efad79",
    "#f76146",
    "#bc4141",
    "#ed8251",
    "#fbc377",
    "#903457",
    "#ffd592"
  ]
  return (
    <>
      {Array.from({ length: 66 }, (_, i) => {
        const y = -300 + i * 9
        const bend = 105 - y * .21
        const path = "M-440 " + y + " q 435 " + bend + " 880 0"
        return (
          <path
            key={i}
            d={path}
            fill="none"
            stroke={colors[(i * 7 + Math.floor(i / 5)) % colors.length]}
            strokeWidth={4 + Math.sin(i * 18) * 3.5}
            opacity={.28 + .16 * Math.cos(i * 31)}
          />
        )
      })}
    </>
  )
}

// Cloud decks follow the curve of each latitude and foreshorten at the limb.
function JetStreams() {
  return (
    <g data-layer="Atmosphere">
      {[
        [-183, 34, 21],
        [-116, 26, 7],
        [-90, 39, 32],
        [-51, 27, 16],
        [49, 33, 11],
        [82, 31, 24],
        [166, 29, 22],
        [187, 43, 11]
      ].map(([height, period, phase], index) => {
        const bend = 54 - height * .12
        return (
          <g key={height} transform={"translate(0 " + height + ")"}>
            {[0, .5].map((offset) => {
              const begin = "-" + ((phase + offset * period) % period) + "s"
              const dur = period + "s"
              return (
                <g key={offset}>
                  <Motion
                    layer="Atmosphere"
                    as="animateMotion"
                    path={"M-355 " + (-bend / 2) + "q355 " + bend + " 710 0"}
                    rotate="auto"
                    calcMode="spline"
                    keyTimes="0;1"
                    keyPoints="0;1"
                    keySplines=".37 0 .63 1"
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                  <g fill={index % 3 === 0 ? "#bd3b38" : "#ffe9b7"} opacity={index % 2 === 0 ? .48 : .63}>
                    <Motion
                      layer="Atmosphere"
                      as="animateTransform"
                      attributeName="transform"
                      type="scale"
                      values=".1 1;1 1;.1 1"
                      keyTimes="0;.5;1"
                      dur={dur}
                      begin={begin}
                      repeatCount="indefinite"
                    />
                    <path
                      d={index % 2 === 0
                        ? "M-136-5Q-43-4-33-10T15-8Q56-4 118-5Q39 0 3-4T-44-4Q-54-1-136-5M-30 0Q6 5 88 0Q30 10-30 0"
                        : "M-96 0Q-22-2-8-6T26-6Q69-2 138-4Q96 2 31-1T-96 0M-48 9Q-2 4 34 9Q-14 9-48 9"}
                    />
                  </g>
                </g>
              )
            })}
          </g>
        )
      })}
    </g>
  )
}

function Storm() {
  return (
    <g transform="translate(-64 9) rotate(2)">
      <path
        d="M-235-12 Q-140 1-65-24 C-13-45 43-12 95-19 Q174-18 255-28 Q156-4 65-3 C32-2 4 46-79 19 Q-112 9-235-12Z"
        fill="#ffc68b"
      />
      <path d="M-196-3 C-73 17-98-27-16-17 Q84-4 132-17 C58 4 49-12 7 10 Q-36 34-94 12Z" fill="#cc4c39" />
      <path
        d="M-140 3Q-88 9-64-9 C-48-20 42-15 11 5 C7 7-33 26-61 1 Q-26 14-16 0 Q-20-6-30-7 Q-54 1-87 6Z"
        fill="#f97847"
      />
      <g transform="translate(-30 0) scale(1 .38)">
        <g>
          <Motion
            as="animateTransform"
            layer="Atmosphere"
            attributeName="transform"
            type="rotate"
            from="0"
            to="-360"
            dur="9s"
            repeatCount="indefinite"
          />
          <path
            d="M-34-8A35 35 0 0 1 34 1Q9-34-17-12Q-34 5-1 16Q-37 14-34-8M27 4Q18 34-19 28Q7 42 27 4"
            fill="#ffb065"
          />
        </g>
      </g>
      <path d="M-94 2 Q-11-29 23 0 Q-3 18-30 14 Q-1 11 11 2 Q-18-21-94 2" fill="#ffdd94" />
    </g>
  )
}
function Rings({ front }: { front: boolean }) {
  return (
    <g clipPath={front ? "url(#space-near)" : "url(#space-far)"}>
      <g transform="scale(1 .214)" fill="none" stroke="url(#space-ring)">
        {[
          [406, 44, .13],
          [434, 10, .34],
          [448, 12, .52],
          [472, 34, .78],
          [498, 16, 1],
          [510, 3, .95],
          [524, 6, .68],
          [546, 24, .83],
          [567, 16, .35],
          [586, 10, .33],
          [598, 3, .6],
          [616, 1, .8],
          [633, 2, .5]
        ].map(([radius, width, alpha]) => <circle key={radius} r={radius} strokeWidth={width} opacity={alpha} />)}
        {Array.from({ length: 42 }, (_, i) => (
          <circle
            key={i}
            r={428 + i * 3.93}
            stroke={i % 3 === 0 ? "#130f34" : "#fff9cb"}
            opacity={.12 + .14 * Math.cos(i * 88)}
            strokeWidth={.8 + i % 4 * .5}
          />
        ))}
        <g data-layer="Rings">
          {[[440, 43], [484, 50], [533, 57], [587, 67]].map(([r, period], i) => (
            <g key={r}>
              <Motion
                layer="Rings"
                as="animateTransform"
                attributeName="transform"
                type="rotate"
                from="0"
                to="-360"
                begin={"-" + (5 + i * 9) + "s"}
                dur={period + "s"}
                repeatCount="indefinite"
              />
              <circle
                r={r}
                stroke="#fff3cb"
                strokeWidth="3.4"
                opacity=".6"
                strokeDasharray="81 29 7 111 5 45 24 200 75 14 2 361"
              />
              <circle
                r={r + 9}
                stroke="#e9f6ff"
                strokeWidth="4"
                opacity=".7"
                strokeDasharray="2 18 3 70 1 65 3 181 1 28 2 58"
              />
              <circle r={r - 3} stroke="#14193d" strokeWidth="5" opacity=".3" strokeDasharray="2 78 40 212 118 300" />
            </g>
          ))}
        </g>
      </g>
    </g>
  )
}

function Orbit({ front }: { front: boolean }) {
  return (
    <g data-layer="Orbit" transform="translate(-210 155)" visibility={front ? "visible" : "hidden"}>
      <Motion
        layer="Orbit"
        as="animate"
        attributeName="visibility"
        calcMode="discrete"
        values={front ? "visible;hidden;visible" : "hidden;visible;hidden"}
        keyTimes="0;0.5;1"
        dur="74s"
        begin="-14s"
        repeatCount="indefinite"
      />
      <g>
        <Motion
          layer="Orbit"
          as="animateMotion"
          path="M-370 -155A580 166 0 0 0 790 -155A580 166 0 0 0 -370 -155Z"
          dur="74s"
          begin="-14s"
          repeatCount="indefinite"
        />
        <circle r="26" fill="url(#space-moon)" />
        <path d="M-24 2q2-18 23-26q-18 9-23 26" fill="#ffedc9" />
      </g>
    </g>
  )
}

/** @internal */
export function SpacePlanet() {
  return (
    <g transform="translate(910 352) rotate(-18)">
      <defs>
        <linearGradient id="space-ring" x1="0" y1=".5" x2="1" y2=".24">
          <stop stopColor="#fff5c9" />
          <stop offset=".25" stopColor="#ffb376" />
          <stop offset=".41" stopColor="#f7764c" />
          <stop offset=".6" stopColor="#e27a7e" />
          <stop offset=".7" stopColor="#6f5486" />
          <stop offset=".735" stopColor="#403e75" />
          <stop offset=".95" stopColor="#a599df" />
          <stop offset="1" stopColor="#e3bfff" />
        </linearGradient>
        <linearGradient id="space-gas" x1=".3" y1="0" x2=".3" y2="1">
          <stop stopColor="#ffe6ac" />
          <stop offset=".22" stopColor="#ffb477" />
          <stop offset=".32" stopColor="#f76442" />
          <stop offset=".39" stopColor="#ffbf7a" />
          <stop offset=".48" stopColor="#d6483b" />
          <stop offset=".56" stopColor="#ff9857" />
          <stop offset=".63" stopColor="#ffd694" />
          <stop offset=".79" stopColor="#c54244" />
          <stop offset="1" stopColor="#684e79" />
        </linearGradient>
        <radialGradient id="space-dusk" cx=".12" cy=".21" r=".83">
          <stop stopColor="#fff7c3" stopOpacity=".54" />
          <stop offset=".26" stopColor="#ffbb8e" stopOpacity="0" />
          <stop offset=".43" stopColor="#e24454" stopOpacity=".24" />
          <stop offset=".59" stopColor="#632b65" stopOpacity=".7" />
          <stop offset=".7" stopColor="#241e55" stopOpacity=".94" />
          <stop offset=".92" stopColor="#0c1239" stopOpacity=".97" />
          <stop offset="1" stopColor="#191d51" stopOpacity=".94" />
        </radialGradient>
        <radialGradient id="space-limb">
          <stop offset=".75" stopColor="#6a89fa" stopOpacity="0" />
          <stop offset=".965" stopColor="#728dfa" stopOpacity=".2" />
          <stop offset="1" stopColor="#a378ff" stopOpacity=".56" />
        </radialGradient>
        <linearGradient id="space-rim" x1=".19" y1=".05" x2=".84" y2=".65">
          <stop stopColor="#fffada" />
          <stop offset=".3" stopColor="#ffac7e" />
          <stop offset=".6" stopColor="#916999" stopOpacity=".2" />
          <stop offset="1" stopColor="#6a92e8" stopOpacity=".34" />
        </linearGradient>
        <clipPath id="space-globe">
          <circle r="278" />
        </clipPath>
        <clipPath id="space-near">
          <rect x="-650" width="1300" height="148" />
        </clipPath>
        <clipPath id="space-far">
          <rect x="-650" y="-148" width="1300" height="148" />
        </clipPath>
      </defs>
      <Orbit front={false} />
      <Rings front={false} />
      <circle r="279" fill="url(#space-gas)" />
      <g clipPath="url(#space-globe)">
        <CloudBands />
        <JetStreams />
        <g data-layer="Atmosphere">
          <g>
            <Motion
              layer="Atmosphere"
              as="animateTransform"
              attributeName="transform"
              type="translate"
              values="-550 -35;0 0;550 -35"
              begin="-15s"
              dur="36s"
              repeatCount="indefinite"
            />
            <Storm />
          </g>
          <g>
            <Motion
              layer="Atmosphere"
              as="animateTransform"
              attributeName="transform"
              type="translate"
              values="-450 0;450 0"
              begin="-24s"
              dur="48s"
              repeatCount="indefinite"
            />
            <path
              d="M-122-127q128 29 206-5t112 6q-96 9-117 15q-30 13-201-16 M-178-88q118 17 133 9t104-2q-130 24-237-7"
              fill="#ffe6b6"
              opacity=".73"
            />
          </g>
        </g>
        <circle r="278" fill="url(#space-dusk)" />
        <path d="M-305 18Q-144 110 304 103L284 156 Q-84 163-305 34Z" fill="#120f33" opacity=".52" />
        <path d="M-305 38Q-88 168 291 144" fill="none" stroke="#161139" strokeWidth="4" opacity=".56" />
        <circle r="278" fill="url(#space-limb)" />
      </g>
      <circle r="278" stroke="url(#space-rim)" strokeWidth="3" fill="none" />
      <Rings front={true} />
      <Orbit front={true} />
    </g>
  )
}
