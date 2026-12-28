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
    <path
      strokeWidth="3.5"
      strokeLinejoin="round"
      d="M0-26C-12-36-28-36-40-31V24C-28 19-12 19 0 29C12 19 28 19 40 24V-31C28-36 12-36 0-26ZM0-26V29"
    />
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
