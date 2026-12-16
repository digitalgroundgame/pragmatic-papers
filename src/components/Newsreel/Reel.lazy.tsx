"use client"

import dynamic from "next/dynamic"

import { Skeleton } from "@/components/ui/skeleton"

// The reel is below every article and behind an experiment, so it loads only where it's shown.
// Its frame (Newsreel) sizes it, so the placeholder only fills it.
export const Reel = dynamic(() => import("./Reel").then((m) => m.Reel), {
  loading: () => <Skeleton className="absolute inset-0 rounded-none" aria-hidden />,
})
