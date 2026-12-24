import { choroplethDisplay } from "./choropleth/display"
import type { AnyDisplay } from "./display"

/** Every display. `__tests__/displays.test.tsx` checks each one against its own example. */
export const DISPLAYS: readonly AnyDisplay[] = [choroplethDisplay]
