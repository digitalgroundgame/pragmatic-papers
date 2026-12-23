import type { AccessArgs } from "payload"

import { isEditor } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import type { User } from "@/payload-types"

/** Editors and above, while the `articleFlags` experiment is on. */
export const canUseArticleFlags = async ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  isEditor(req.user as User | null) &&
  (await experimentOn({ payload: req.payload, req }, "articleFlags"))
