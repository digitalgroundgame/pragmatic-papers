// Load .env files
import "dotenv/config"

import { vi } from "vitest"

// Everything a test needs from a document (Testing Library, its matchers, the stubs for what
// jsdom lacks). A test running in plain Node skips the cost of importing it.
if (typeof document !== "undefined") await import("./vitest.setup.dom")

// Components that load their heavy parts lazily (`*.lazy.tsx`: `next/dynamic` or
// `React.lazy`) render nothing on their first pass, then the real component once its chunk
// arrives. Tests assert on markup synchronously, so they get the real component directly.
// What the lazy loading buys is checked in the build: `pnpm bundle-size`.
vi.mock("@/blocks/Code/Component.lazy", () => import("@/blocks/Code/Component.client"))
vi.mock("@/blocks/Form/FormBlockClient.lazy", () => import("@/blocks/Form/FormBlockClient"))
vi.mock(
  "@/blocks/InteractiveMap/InteractiveMapClient.lazy",
  () => import("@/blocks/InteractiveMap/InteractiveMapClient"),
)
vi.mock(
  "@/blocks/MediaCollageBlock/component.lazy",
  () => import("@/blocks/MediaCollageBlock/component"),
)
vi.mock("@/blocks/Merch/MerchCarousel.lazy", () => import("@/blocks/Merch/MerchCarousel"))
vi.mock("@/components/Media/lazy", async () => ({
  AudioMedia: (await import("@/components/Media/AudioMedia")).AudioMedia,
  VideoMedia: (await import("@/components/Media/VideoMedia")).VideoMedia,
}))
vi.mock("@/components/Logo/AnimatedLogo.lazy", async () => ({
  LazyAnimatedLogo: (await import("@/components/Logo/AnimatedLogo")).AnimatedLogo,
}))
