import type { GroupProgress } from "@/plugins/achievements/reading/types"

export const volumeName = ({ title, number }: Pick<GroupProgress, "title" | "number">): string =>
  number === null ? title : `Volume ${number}`
