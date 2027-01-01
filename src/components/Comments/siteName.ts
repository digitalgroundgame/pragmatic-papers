"use client"

import { createContext } from "react"

import { DEFAULT_SITE_NAME } from "@/utilities/siteName"

/** The site's name from Settings, which the staff badges say whom they work for by. */
export const SiteNameContext = createContext(DEFAULT_SITE_NAME)
