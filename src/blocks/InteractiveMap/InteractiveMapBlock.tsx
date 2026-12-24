import React from "react"

import { Choropleth } from "@/charts/choropleth/Choropleth"
import type { InteractiveMapBlock as InteractiveMapBlockProps } from "@/payload-types"

import { toChoroplethData } from "./data"

type Props = InteractiveMapBlockProps & {
  className?: string
}

export const InteractiveMapBlock: React.FC<Props> = ({ className, sources, ...fields }) => (
  <Choropleth data={toChoroplethData(fields)} sources={sources ?? []} className={className} />
)
