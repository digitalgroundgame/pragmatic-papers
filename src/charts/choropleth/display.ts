import { defineDisplay } from "@/charts/display"

import { type ChoroplethData, choroplethExample, choroplethPicture, choroplethSchema } from "./data"

export const choroplethDisplay = defineDisplay<ChoroplethData>({
  id: "choropleth",
  label: "Choropleth map",
  description:
    "Regions of a map shaded by a value, such as election margins by district. Takes one map or several to compare.",
  schema: choroplethSchema,
  example: choroplethExample,
  load: () => import("./Choropleth").then((m) => m.Choropleth),
  picture: choroplethPicture,
})
