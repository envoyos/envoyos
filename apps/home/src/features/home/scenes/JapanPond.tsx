/**
 * The pond is drawn from the bottom up, with moving shadows on the gravel bed.
 * @stability unstable
 * @since 0.0.1
 */
import { Motion } from "./Motion.tsx"

function Koi({ id, base, spots, dur }: { id: string; base: string; spots: string; dur: string }) {
  return (
    <g id={id} fill={base}>
      <g>
        <Motion
          layer="Koi"
          as="animateTransform"
          attributeName="transform"
          type="rotate"
          values="-13 -17 0;13 -17 0;-13 -17 0"
          dur={dur}
          repeatCount="indefinite"
          calcMode="spline"
          keySplines=".4 0 .6 1;.4 0 .6 1"
        />
        <path d="M-17-8Q-30-6-48-2L-70-14Q-68-6-59 0Q-68 6-66 14L-46 2-17 9Z" opacity=".88" />
        <path d="M-47 0l-17-9m17 9-15 8m15-8h21" stroke="#fff5ce" strokeWidth="1" opacity=".6" />
      </g>
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(1 ${side})`}>
          <g>
            <Motion
              layer="Koi"
              as="animateTransform"
              attributeName="transform"
              type="rotate"
              values="-6 17 9;19 17 9;-6 17 9"
              dur={dur}
              repeatCount="indefinite"
            />
            <path d="M22 10Q15 27 1 21L6 12Z" opacity=".86" />
            <path d="M18 11L4 20M19 11L10 20" stroke="#fffce3" opacity=".6" />
          </g>
          <path d="M-8 8Q-12 16-26 13L-21 6Z" opacity=".82" />
        </g>
      ))}
      <path d="M44 0Q44-11 21-14Q-2-17-38 0Q-2 17 21 14Q44 11 44 0Z" />
      <path
        fill={spots}
        d="M40-7L34-1Q27 4 21 3L18-10 24-13Q32-12 40-7ZM22 13L16 1 8 4 3 0-6 4-3 11Q7 15 22 13ZM7-13L-1-6-12-9-10-2-22 3-30-2Q-14-10 7-13Z"
      />
      <path d="M-25 0Q2-8 17-2L10 0Z" fill="#fffdeb" opacity=".54" />
      <path d="M41 3l9 3m-9-9 9-3" fill="none" stroke={base} />
      <path d="M30-10q3-1 4 2l-3 1ZM30 10q3 1 4-2l-3-1Z" fill="#203838" />
    </g>
  )
}

function Swim() {
  const paths = [
    ["vermilion", 770, 683, 1.39, "M0 0C83 -64 190 -21 123 38S-91 75 -97 12S-51 39 0 0Z", 37],
    ["gold", 695, 590, .9, "M0 0C-53 8 -120 -30 -65 -65S95 -64 95 0S51 -8 0 0Z", 31],
    ["ink", 515, 727, 1, "M0 0C-36 -44 -142 -3 -80 60S131 79 93 29S36 44 0 0Z", 43],
    ["vermilion", 888, 498, .72, "M0 0C54 32 47 82 -27 59S-137 5 -108 -57S-41 -24 0 0Z", 32],
    ["gold", 1020, 755, .75, "M0 0C-34 47 67 116 129 26S69 -94 0 0Z", 24]
  ] as const
  return (
    <g data-layer="Koi">
      <defs>
        <Koi id="japan-vermilion" base="#fff3d3" spots="#f14418" dur="2.8s" />
        <Koi id="japan-gold" base="#ffab19" spots="#ffe260" dur="1.9s" />
        <Koi id="japan-ink" base="#fff6eb" spots="#2d3443" dur="2.4s" />
      </defs>
      {paths.map(([name, x, y, scale, path, seconds], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          {[true, false].map((shadow) => (
            <g key={String(shadow)} transform={shadow ? "translate(-11 16)" : undefined}>
              <g>
                <Motion
                  layer="Koi"
                  as="animateMotion"
                  path={path}
                  rotate="auto"
                  dur={seconds + "s"}
                  begin={-i * 3 + "s"}
                  repeatCount="indefinite"
                />
                <g transform={`scale(${scale})`}>
                  {shadow
                    ? <path d="M46 0Q36-25-38 0L-67-11-59 1-66 13-38 1Q36 25 46 0Z" fill="#022f35" opacity=".45" />
                    : <use href={"#japan-" + name} />}
                </g>
              </g>
            </g>
          ))}
        </g>
      ))}
    </g>
  )
}

function WaterLilies() {
  return (
    <>
      <defs>
        <linearGradient id="japan-pad" x2=".3" y2="1">
          <stop stopColor="#c3df59" />
          <stop offset="1" stopColor="#367932" />
        </linearGradient>
        <g id="japan-pad-leaf">
          <ellipse rx="40" ry="18" cy="6" fill="#043e38" opacity=".7" />
          <path d="M-31 12A40 18 0 1 1-16 16L0 0Z" fill="url(#japan-pad)" stroke="#b9d25d" />
          <path
            d="M-35-5L0 0-22-13M-2-14L0 0 19-13M36-6L0 0 35 7M0 0L15 14"
            stroke="#e4ef76"
            strokeWidth="1.4"
            opacity=".53"
            fill="none"
          />
        </g>
        <g id="japan-lotus">
          <path fill="#ed6392" d="M0 2Q-19 4-31-15L-15-12-18-25-7-19 0-34 8-19 18-25 15-13 33-17Q26 3 0 2Z" />
          <path fill="#ffc9cf" d="M-3 3Q-26-5-22-22L-8-12 0-29 8-12 23-22Q19 6-3 3Z" />
          <ellipse cy="-7" rx="8" ry="6" fill="#ffa824" />
          <path fill="#fff2dc" d="M0 4Q-22 5-29-4L-12-3-10-13-2-4 7-12 8-4 23-7 17-1 28-2Q17 5 0 4Z" />
        </g>
      </defs>
      {[
        [377, 683, .89],
        [288, 736, .75],
        [319, 780, 1.1],
        [347, 721, 1.2],
        [314, 679, .63],
        [420, 788, .85],
        [394, 760, .68],
        [284, 806, 1.4],
        [1182, 674, 1],
        [1226, 704, 1.3],
        [1278, 687, .8],
        [1249, 750, .8],
        [615, 467, .61],
        [673, 451, .4]
      ].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <use href="#japan-pad-leaf" transform={`rotate(${i * 14 % 28 - 14})`} />
          {i % 3 === 0 && <use href="#japan-lotus" transform="translate(3 -6) scale(.9)" />}
        </g>
      ))}
    </>
  )
}

/** @internal */
export function Pond() {
  return (
    <>
      <defs>
        <radialGradient id="japan-pond" cx=".52" cy=".31" r=".66">
          <stop stopColor="#88d8a5" />
          <stop offset=".33" stopColor="#3ba99a" />
          <stop offset=".66" stopColor="#167679" />
          <stop offset="1" stopColor="#07383e" />
        </radialGradient>
        <linearGradient id="japan-waterlight" x2=".2" y2="1">
          <stop stopColor="#ffef9c" stopOpacity=".72" />
          <stop offset="1" stopColor="#78ffef" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect y="285" width="1600" height="615" fill="url(#japan-pond)" />
      <path
        d="M580 288Q675 337 611 424L738 384 517 670 811 622 903 435 922 285Z"
        opacity=".63"
        fill="url(#japan-waterlight)"
      />
      <path
        fill="#133c37"
        opacity=".26"
        d="M271 300L635 332 707 423 668 478 586 510 488 596 433 607 431 655 389 713 425 760 554 799 590 843 583 900H0ZM955 309L894 438 952 463 990 551 1067 613 1177 638 1140 701 1192 722 1231 788 1092 900H1600V299Z"
      />
      <path
        fill="#c5fff1"
        opacity=".15"
        d={Array.from(
          { length: 184 },
          (_, i) => `M${298 + i * 137 % 952} ${309 + i * i * 11 % 586}l${8 + i % 36} 1-8 1Z`
        ).join("")}
      />
      <Swim />
      <g data-layer="Ripples" fill="none" stroke="#dffff2">
        {[[781, 337], [1097, 650], [626, 574], [362, 720], [1219, 761], [984, 834], [508, 631]].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            {[0, 1].map((k) => {
              const begin = -i * 1.5 - k * 1.3 + "s"
              const dur = i < 2 ? "2.6s" : "8s"
              return (
                <ellipse key={k} rx="53" ry="17" opacity=".35">
                  <Motion
                    layer="Ripples"
                    as="animateTransform"
                    attributeName="transform"
                    type="scale"
                    from=".12"
                    to="1.36"
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                  <Motion
                    layer="Ripples"
                    as="animate"
                    attributeName="opacity"
                    values=".2;.87;0"
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                </ellipse>
              )
            })}
          </g>
        ))}
        {Array.from({ length: 5 }, (_, i) => (
          <path
            key={i}
            d={Array.from(
              { length: 52 },
              (_, j) => `M${407 + j * 223 % 786} ${302 + (j * 69 + i * 63) % 511}h${2 + j * 17 % 22}`
            ).join("")}
            strokeWidth={1 + i % 2}
          >
            <Motion
              layer="Ripples"
              as="animate"
              attributeName="opacity"
              values=".06;.42;.06"
              begin={-i + "s"}
              dur="4.7s"
              repeatCount="indefinite"
            />
            <Motion
              layer="Ripples"
              as="animateTransform"
              attributeName="transform"
              type="translate"
              values="-14 0;14 0;-14 0"
              begin={-i + "s"}
              dur="10s"
              repeatCount="indefinite"
              calcMode="spline"
              keySplines=".4 0 .6 1;.4 0 .6 1"
            />
          </path>
        ))}
      </g>
      <WaterLilies />
    </>
  )
}
