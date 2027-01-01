import React from "react"
import { addons, types } from "storybook/manager-api"

import { ReportBugTool } from "../src/stories/ReportBugTool"

addons.register("report-bug", () => {
  addons.add("report-bug/tool", {
    type: types.TOOL,
    title: "Report a bug",
    match: ({ viewMode }) => viewMode === "story" || viewMode === "docs",
    render: () => <ReportBugTool />,
  })
})
