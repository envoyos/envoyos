/**
 * Lake at dawn. A fixed viewBox keeps both shores aligned on narrow screens.
 * @stability unstable
 * @since 0.0.1
 */
const sequence = (length: number) => Array.from({ length }, (_, index) => index)

/**
 * Decorative layers move independently of the clock and launcher.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Lake() {
  return (
    <svg className="lake" aria-hidden="true" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#9ac4d6" />
          <stop offset=".55" stopColor="#f7d7c4" />
          <stop offset="1" stopColor="#ffd79e" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="#f9dac2" />
          <stop offset=".26" stopColor="#a7c8cc" />
          <stop offset="1" stopColor="#578499" />
        </linearGradient>
        <linearGradient id="snow" x2="0" y2="1">
          <stop stopColor="#a19aba" />
          <stop offset="1" stopColor="#edbdba" />
        </linearGradient>
        <g id="cedar">
          <path fill="currentColor" d="M0 0l-10 32 5-2-12 24 9-3-15 24 21-4v12h4V71l21 4L9 51l9 3L6 30l5 2Z" />
        </g>
        <g id="petal">
          <path d="M0 0Q-9-8-4-13L0-11 3-14Q10-7 0 0" fill="#ffe4dc" />
        </g>
        <g id="house">
          <path fill="#fae3c4" d="M0 0h37v22H0z" />
          <path fill="#736b79" d="M-5 3 3-9h30L43 3" />
          <path stroke="#aa8381" strokeWidth="7" d="M8 10v6m11-6v6m10-6v12" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0h1600v1000H0z" />
      <g className="stars">
        {sequence(54).map((i) => (
          <circle key={i} cx={i * 97 % 1600} cy={i * 71 % 375} r={i % 3 === 0 ? 2 : 1.2} fill="white" />
        ))}
      </g>
      <circle cx="1026" cy="483" r="70" fill="#fff1cf" />
      <g className="cloud" fill="#fff7e5" opacity=".65">
        <path d="M86 293q76-12 112-9 38-45 80-8 48-6 67 6l116 9Z" />
        <path d="M1091 356q88-8 118-16 46-58 94-18 49-7 77 16l179 16Z" />
        <path d="M274 436q98-6 136-14 35-23 68 1l154 11Z" />
      </g>
      <path fill="url(#snow)" d="M80 652Q435 584 683 403l64-1Q947 551 1300 640Z" />
      <path fill="#fff0df" d="M516 509 683 403l64-1 147 96-91-40 21 30-81-57 11 35-33-29-42 55 12-47-72 51 25-38Z" />
      <path fill="#948fae" opacity=".6" d="m682 445-104 95-165 54 142-66ZM712 476l-60 90-70 15Z" />
      <path fill="#9a99ae" d="M0 484 200 507 391 592 564 621 720 594 848 621 1155 532 1333 551 1600 466V665H0Z" />
      <path fill="#658597" d="M0 448 198 528 358 550 458 602 724 659 987 617 1114 583 1213 603 1600 495V691H0Z" />
      <path fill="url(#water)" d="M0 646H1600V1000H0z" />
      {sequence(36).map((i) => (
        <use key={i} href="#house" transform={`translate(${i * 47} ${621 + Math.sin(i * 5) * 6}) scale(.86)`} />
      ))}
      <path fill="#516e7d" d="M0 641H1600v9H0z" />
      <g className="ripples">
        {sequence(120).map((i) => (
          <rect
            key={i}
            x={i * 179 % 1600}
            y={657 + i * 61 % 310}
            width={12 + i * 7 % 90}
            height="2"
            rx="1"
            fill="#fff4dc"
            opacity=".45"
          />
        ))}
      </g>
      <path fill="#395969" d="M0 573 350 642 589 696H0ZM1600 555 1170 662 1081 684H1600Z" />
      {sequence(70).map((i) => (
        <use
          key={i}
          href="#cedar"
          color={i % 3 ? "#355965" : "#416675"}
          transform={`translate(${i % 2 ? 1600 - i * 7 : i * 7} ${470 + i * 2.6}) scale(${1.8 - i * .022})`}
        />
      ))}
      <g transform="translate(914 675)">
        <path stroke="#9a463e" strokeWidth="8" d="M-33 0-39 83M33 0 39 83M-49 22H49" />
        <path stroke="#502f3c" strokeWidth="6" d="M-39 68v15M39 68v15" />
        <path d="M-68-7Q0 4 68-7L59 6Q0 15-59 6Z" fill="#a8483d" />
        <path d="M-71-10Q0 0 71-10" fill="none" stroke="#423949" strokeWidth="5" />
      </g>
      <path fill="#294452" d="M0 766q112-40 252 26l243 74 356 47 257-42 492-107v236H0Z" />
      <path fill="#443943" d="M-10 912H1610V1000H-10z" />
      <path fill="#936655" d="M0 887H1600V912H0Z" />
      <g className="cat" transform="translate(590 885)">
        <path fill="#fff0d7" d="M-62 0q-14-56 47-54l2-28 19 15h21l17-15 4 34Q63-29 43 0Z" />
        <path fill="#e8a275" d="M-13-82 6-67-11-48ZM44-82 27-67 48-46ZM-49-43Q-37-32-33-49L-21-53Q-30-65-49-43" />
        <path stroke="#543c45" strokeWidth="3" fill="none" d="M0-38q6 6 12 0m13 0q6 6 12 0M16-31h5" />
        <path d="M-50-13Q-96-16-86 25T-120 49" stroke="#edaa79" strokeWidth="15" strokeLinecap="round" fill="none" />
      </g>
      <g className="blossoms">
        <path d="M-10 368Q76 106 406 93L619 0M125 162 269-10" stroke="#463f50" strokeWidth="32" fill="none" />
        {sequence(160).map((i) => (
          <circle
            key={i}
            cx={i * 97 % 610}
            cy={i * 63 % 230 - i * 97 % 610 * .34}
            r={16 + i % 31}
            fill={["#c48091", "#f5b6b7", "#f9c7c5", "#ffe0d5"][i % 4]}
          />
        ))}
      </g>
      {sequence(15).map((i) => (
        <g key={i} transform={`translate(${i * 239 % 1600} -20)`}>
          <g className="fall" style={{ animationDelay: -i * 3.7 + "s", animationDuration: 17 + i % 8 + "s" }}>
            <use href="#petal" />
          </g>
        </g>
      ))}
    </svg>
  )
}
