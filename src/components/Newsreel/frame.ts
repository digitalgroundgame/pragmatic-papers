export type NewsreelOrientation = "vertical" | "horizontal"

/** The reel's frame. Vertical stays under 80% of the screen's height, so a phone sees all of it. */
export const FRAME: Record<NewsreelOrientation, string> = {
  vertical: "mx-auto aspect-[9/16] w-full max-w-[calc(80svh*9/16)]",
  horizontal: "aspect-[4/5] w-full sm:aspect-video",
}
