import { getGlobal } from "@/data/globals"
import { DEFAULT_SITE_NAME } from "@/utilities/siteName"

/** The site's name, from System → Settings → General. */
export const getSiteName = async (): Promise<string> =>
  (await getGlobal("site-settings")).general?.siteName || DEFAULT_SITE_NAME
