const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })

/** A count short enough for a badge: 999, 1.2K, 3M. */
export const formatCount = (count: number): string => compact.format(count)
