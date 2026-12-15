"use client"

import dynamic from "next/dynamic"

import { Skeleton } from "@/components/ui/skeleton"

// The reel is below every article and behind an experiment, so it loads only where it's shown.
export const Reel = dynamic(() => import("./Reel").then((m) => m.Reel), {
  loading: () => (
    <Skeleton className="aspect-[4/5] w-full rounded-sm sm:aspect-video" aria-hidden />
  ),
})
