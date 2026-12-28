import React, { useId } from "react"

interface MarkProps {
  className?: string
}

interface CurvedProps {
  d: string
  size: number
  spacing?: number
  children: string
}

const Curved: React.FC<CurvedProps> = ({ d, size, spacing = 1.5, children }) => {
  const id = useId()
  return (
    <>
      <path id={id} d={d} stroke="none" />
      <text
        className="fill-current font-sans font-bold"
        stroke="none"
        fontSize={size}
        letterSpacing={spacing}
        textAnchor="middle"
      >
        <textPath href={`#${id}`} startOffset="50%">
          {children}
        </textPath>
      </text>
    </>
  )
}

const SEAL_EDGE = Array.from({ length: 80 }, (_, i) => {
  const radius = i % 2 ? 92 : 98
  const angle = (i / 80) * 2 * Math.PI
  return `${(radius * Math.cos(angle)).toFixed(1)},${(radius * Math.sin(angle)).toFixed(1)}`
}).join(" ")

const OPEN_BOOK =
  "M0-26C-12-36-28-36-40-31V24C-28 19-12 19 0 29C12 19 28 19 40 24V-31C28-36 12-36 0-26ZM0-26V29"

/** A round seal with an open book. */
export const Seal: React.FC<MarkProps> = ({ className }) => (
  <svg
    viewBox="-104 -104 208 208"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <polygon points={SEAL_EDGE} strokeWidth="3" />
    <circle r="82" />
    <circle r="54" />
    <Curved d="M-63 0a63 63 0 0 1 126 0" size={15}>
      THE PRAGMATIC
    </Curved>
    <Curved d="M-73 0a73 73 0 0 0 146 0" size={15}>
      PAPERS
    </Curved>
    <path strokeWidth="3.5" strokeLinejoin="round" d={OPEN_BOOK} />
  </svg>
)

/** The same seal pressed into the paper: a lit edge beside a shaded one. */
export const PressedSeal: React.FC<MarkProps> = ({ className }) => (
  <Seal
    className={`${className ?? ""} text-[#e9e2d1] [filter:drop-shadow(1px_1px_0_#fff)_drop-shadow(-1px_-1px_0_#00000040)]`}
  />
)

/** A postmark, its cancelling waves trailing off to the right. */
export const Postmark: React.FC<MarkProps> = ({ className }) => (
  <svg
    viewBox="-76 -76 330 152"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    aria-hidden="true"
  >
    <circle r="72" />
    <circle r="47" strokeWidth="1.8" />
    <Curved d="M-54 0a54 54 0 0 1 108 0" size={10.5} spacing={0.9}>
      THE PRAGMATIC PAPERS
    </Curved>
    <Curved d="M-64 0a64 64 0 0 0 128 0" size={12}>
      FIRST SUBSCRIBERS
    </Curved>
    <text
      y="9"
      className="fill-current font-sans font-bold"
      stroke="none"
      fontSize="26"
      textAnchor="middle"
    >
      2026
    </text>
    {[-42, -25, -8, 9, 26, 43].map((y) => (
      <path key={y} d={`M${Math.abs(y) < 30 ? 80 : 66} ${y}q14-10 28 0t28 0t28 0t28 0t28 0t28 0`} />
    ))}
  </svg>
)

const Line: React.FC<{ y: number; size: number; spacing?: number; children: string }> = ({
  y,
  size,
  spacing = 1.5,
  children,
}) => (
  <text
    y={y}
    className="fill-current font-sans font-bold"
    stroke="none"
    fontSize={size}
    letterSpacing={spacing}
    textAnchor="middle"
  >
    {children}
  </text>
)

/** A drafting of an open book, with its center lines and measurements. */
export const Drafting: React.FC<MarkProps> = ({ className }) => (
  <svg
    viewBox="-92 -76 184 152"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden="true"
  >
    <circle r="54" strokeDasharray="5 4" />
    <path d="M-70 0h140M0-66v132" strokeDasharray="14 4 3 4" strokeWidth="1" />
    <path d={OPEN_BOOK} strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M-40 32v36M40 32v36M-40 62h80M-40 62l7-3v6zM40 62l-7-3v6z" />
    <path d="M46-34h36M46 27h36M76-34v61M76-34l-3 7h6zM76 27l-3-7h6z" />
  </svg>
)

/** The printed heading of a telegram form. */
export const TelegramForm: React.FC<MarkProps> = ({ className }) => (
  <svg
    viewBox="-100 -58 200 116"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <rect x="-97" y="-55" width="194" height="110" strokeWidth="4" />
    <rect x="-90" y="-48" width="180" height="96" strokeWidth="1.5" />
    <Line y={-27} size={8.5} spacing={0.5}>
      THE PRAGMATIC PAPERS
    </Line>
    <Line y={12} size={27} spacing={2}>
      TELEGRAM
    </Line>
    <path d="M-90 24h180" strokeWidth="1.5" />
    <Line y={40} size={11}>
      DELIVERED BY HAND
    </Line>
    <path
      className="fill-current"
      stroke="none"
      d="M-72-44l-12 14h8l-5 12 14-16h-8l7-10zM72-44l12 14h-8l5 12-14-16h8l-7-10z"
    />
  </svg>
)

/** A paper bookplate pasted onto the marbling. */
export const Bookplate: React.FC<MarkProps> = ({ className }) => (
  <svg
    viewBox="-62 -76 124 152"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <rect
      x="-61"
      y="-75"
      width="122"
      height="150"
      rx="2"
      className="fill-[#f3e8d2]"
      stroke="none"
    />
    <rect x="-54" y="-68" width="108" height="136" strokeWidth="3" />
    <rect x="-48" y="-62" width="96" height="124" strokeWidth="1" />
    <Line y={-40} size={13}>
      EX LIBRIS
    </Line>
    <path
      d={OPEN_BOOK}
      transform="translate(0 6) scale(.85)"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    <Line y={46} size={9} spacing={0.6}>
      THE PRAGMATIC
    </Line>
    <Line y={57} size={9} spacing={0.6}>
      PAPERS
    </Line>
  </svg>
)
