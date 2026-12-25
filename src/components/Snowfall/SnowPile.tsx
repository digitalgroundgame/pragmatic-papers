"use client"

import React from "react"

import { useSnow } from "./snow"

/** One stretch of the drift, repeated along the pile, so both its edges end where they start. */
const DRIFT =
  "M0 19C13.7 17.8 26.3 13.5 38 13C49.7 12.5 56.7 17.2 70 16C83.3 14.8 103 7.2 118 6C133 4.8 147 9.8 160 9C173 8.2 181 1.8 196 1C211 0.2 234 2.2 250 4C266 5.8 280 11 292 12C304 13 308.7 8.8 322 10C335.3 11.2 355.7 18 372 19C388.3 20 405 15.8 420 16C435 16.2 447.8 20.5 462 20C476.2 19.5 490.7 14 505 13C519.3 12 532.2 15.5 548 14C563.8 12.5 583.3 5.2 600 4C616.7 2.8 634 7.2 648 7C662 6.8 669.3 2 684 3C698.7 4 721.7 11.5 736 13C750.3 14.5 755.7 10.8 770 12C784.3 13.2 806 19.2 822 20C838 20.8 853 18.7 866 17C879 15.3 888 10.8 900 10C912 9.2 923.3 13.2 938 12C952.7 10.8 971 4 988 3C1005 2 1025.7 4.2 1040 6C1054.3 7.8 1062 12.8 1074 14C1086 15.2 1098.3 12 1112 13C1125.7 14 1141.3 19 1156 20C1170.7 21 1186.3 20.2 1200 19V33C1176.7 32.7 1155 31.7 1130 32C1105 32.3 1078.3 34.8 1050 35C1021.7 35.2 993.3 33.2 960 33C926.7 32.8 883.3 34.2 850 34C816.7 33.8 790 31.8 760 32C730 32.2 698.3 34.8 670 35C641.7 35.2 620 33.2 590 33C560 32.8 521.7 34.2 490 34C458.3 33.8 426.7 32.2 400 32C373.3 31.8 356.7 32.5 330 33C303.3 33.5 270 35.2 240 35C210 34.8 178.3 32.2 150 32C121.7 31.8 95 33.8 70 34C45 34.2 23.3 33.3 0 33Z"

interface SnowPileProps {
  /** The reader's date, for stories and tests. */
  today?: Date
}

/**
 * Snow lying over the footer's top border while it falls, spilling a little onto the footer and
 * the content above. The page's color behind the footer hides the flakes that reach it, so they
 * look like they land in the pile. Its parent is `relative`, in front of the snow, and has the
 * border 0.5rem below its top.
 */
export function SnowPile({ today }: SnowPileProps): React.ReactNode {
  if (useSnow(today) !== "falling") return null
  return (
    <div
      aria-hidden="true"
      data-slot="snow-pile"
      className="pointer-events-none motion-reduce:hidden print:hidden"
    >
      <div className="bg-background absolute inset-x-0 top-2 bottom-0 -z-10" />
      <div className="absolute inset-x-0 -top-[21px] container drop-shadow-[0_-1px_0_var(--color-sky-300)] dark:drop-shadow-none">
        {/* The tall top corners taper the pile's ends down to the border. */}
        <div className="mx-[3%] h-9 overflow-hidden [border-radius:5rem_5rem_2rem_2rem/100%_100%_6px_6px] text-sky-100 dark:text-white">
          <svg className="size-full">
            <pattern id="snow-drift" width="1200" height="36" patternUnits="userSpaceOnUse">
              <path d={DRIFT} fill="currentColor" />
            </pattern>
            <rect width="100%" height="100%" fill="url(#snow-drift)" />
          </svg>
        </div>
      </div>
    </div>
  )
}
