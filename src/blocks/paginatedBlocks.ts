import type { Page } from "@/payload-types"

/** The blocks whose list runs over several pages, so a page holding one has later pages. */
const PAGINATED_BLOCK_TYPES: ReadonlySet<string> = new Set(["topicsList", "volumeView"])

/** Whether a layout holds a list with later pages (`<page>/page/<n>`). */
export const hasPaginatedBlock = (
  blocks: Pick<Page["layout"][number], "blockType">[] | null | undefined,
): boolean => !!blocks?.some((block) => PAGINATED_BLOCK_TYPES.has(block.blockType))
