export type NewsreelOrientation = "vertical" | "horizontal"

/**
 * The reel's frame, as wide as its column. Vertical is a phone's 9:16 on phones and in a
 * desktop side column; a column between (tablets) gets 16:9, or the reel would run off screen.
 */
export const FRAME: Record<NewsreelOrientation, string> = {
  vertical: "aspect-[9/16] w-full sm:aspect-video lg:aspect-[9/16]",
  horizontal: "aspect-[4/5] w-full sm:aspect-video",
}
