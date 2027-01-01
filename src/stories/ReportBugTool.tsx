import React from "react"
import { Button } from "storybook/internal/components"
import { type API, useStorybookApi } from "storybook/manager-api"
import { styled } from "storybook/theming"

import { type Args, type ChangedStory, changedArgs, reportBugUrl } from "./reportBug"

const COMMIT = process.env.STORYBOOK_COMMIT

type PreviewWindow = Window & {
  __STORYBOOK_PREVIEW__?: {
    storyStoreValue?: { args: { initialArgsByStoryId: Record<string, Args | undefined> } }
  }
}

const previewFrame = () =>
  document.querySelector<HTMLIFrameElement>("iframe#storybook-preview-iframe")

/** The toolbar is told a story's starting settings only when it's opened by itself, not on a docs page. */
const startingArgs = (id: string) =>
  (previewFrame()?.contentWindow as PreviewWindow | null | undefined)?.__STORYBOOK_PREVIEW__
    ?.storyStoreValue?.args.initialArgsByStoryId[id]

/** The stories on the page: the open one, or all of a docs page's. */
function storiesOnPage(api: API) {
  const open = api.getCurrentStoryData()
  if (!open || open.type === "story") return open ? [open] : []
  return Object.values(api.getIndex()?.entries ?? {}).flatMap(({ title, id }) => {
    const entry = title === open.title ? api.getData(id) : undefined
    return entry?.type === "story" ? [entry] : []
  })
}

function reportBug(api: API) {
  const open = api.getCurrentStoryData()
  if (!open) return
  const changed: ChangedStory[] = storiesOnPage(api).flatMap(({ id, name, initialArgs, args }) => {
    const settings = args && changedArgs(initialArgs ?? startingArgs(id) ?? {}, args)
    if (!settings) return []
    const { managerHref } = api.getStoryHrefs(id, {
      base: "origin",
      inheritArgs: false,
      queryParams: { args: settings.param },
    })
    return { name, link: managerHref, leftOut: settings.leftOut }
  })
  const link =
    open.type === "story" && changed[0]
      ? changed[0].link
      : api.getStoryHrefs(open.id, {
          base: "origin",
          viewMode: open.type === "story" ? "story" : "docs",
        }).managerHref
  const url = reportBugUrl({
    title: open.title,
    name: open.name,
    link,
    width: previewFrame()?.clientWidth ?? window.innerWidth,
    changed,
    commit: COMMIT,
    userAgent: navigator.userAgent,
  })
  window.open(url, "_blank", "noopener")
}

/** A phone's toolbar scrolls sideways, so this stays at its edge rather than out of sight. */
const StickyButton = styled(Button)(({ theme }) => ({
  position: "sticky",
  right: 0,
  background: theme.barBg,
}))

export const ReportBugTool: React.FC = () => {
  const api = useStorybookApi()
  return (
    <StickyButton
      variant="ghost"
      padding="small"
      ariaLabel="Report a bug"
      tooltip="Report a bug on GitHub, with a link to this page as it's set now"
      onClick={() => reportBug(api)}
    >
      Report a bug
    </StickyButton>
  )
}
