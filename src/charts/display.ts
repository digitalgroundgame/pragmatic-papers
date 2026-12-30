import type { JSONField } from "payload"
import type { ReactNode } from "react"

/** JSON Schema, in the form a Payload JSON field checks a value against when it's saved. */
export type DisplaySchema = NonNullable<JSONField["jsonSchema"]>["schema"]

/**
 * One way to draw data: a choropleth, a counter. A display is generic; the data makes a chart
 * out of it. `displays.ts` lists them.
 */
export interface Display<Data> {
  /** Names the display wherever it's picked by name, so it can't change once data uses it. */
  id: string
  label: string
  /** What it's for, and what data suits it, in a sentence. */
  description: string
  /** The data's format. Descriptions in it are the instructions for whoever writes the data. */
  schema: DisplaySchema
  /** Small, complete data that matches `schema`. */
  example: Data
  /** Its component, imported on use so that a page loads only the displays it shows. */
  load: () => Promise<(props: { data: Data }) => ReactNode>
  /** The chart as one standalone SVG, for feeds and images. Null when there's nothing to draw. */
  picture: (data: Data) => string | null
}

/** A display whose data type is no longer known: what the registry holds. */
export type AnyDisplay = Omit<Display<never>, "example"> & { example: unknown }

/** Declare a display with its data typed, for the registry to hold. */
export function defineDisplay<Data>(display: Display<Data>): AnyDisplay {
  return display
}
