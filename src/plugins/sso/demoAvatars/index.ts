import { readFile } from "node:fs/promises"
import path from "node:path"

import type { Media } from "@/payload-types"
import { seedOnce, type SeedOutcome } from "@/utilities/seedOnce"
import type { Payload } from "payload"

/** Drawn pictures for made-up accounts, never given to a real one. Each is `<name>.svg` here. */
export const DEMO_AVATARS = [
  "owl",
  "fox",
  "cat",
  "bear",
  "rabbit",
  "raccoon",
  "penguin",
  "hedgehog",
  "duck",
  "badger",
  "koala",
  "tortoise",
] as const

export type DemoAvatar = (typeof DEMO_AVATARS)[number]

// From the working directory, not `import.meta.url`, which the build rewrites. next.config.ts
// traces the drawings into the image.
export const DEMO_AVATARS_DIR = path.resolve(process.cwd(), "src/plugins/sso/demoAvatars")

const SIZE = 1024

async function uploadDemoAvatar(
  payload: Payload,
  name: DemoAvatar,
  context: Record<string, unknown>,
): Promise<Media> {
  // Payload's own sharp: importing it here would break the Worker build.
  const { sharp } = payload.config
  if (!sharp) throw new Error("The demo avatars need `sharp` in the Payload config")
  const svg = await readFile(path.join(DEMO_AVATARS_DIR, `${name}.svg`))
  // Payload makes no sizes for an SVG, and a byline only shows the square one.
  const data = await sharp(svg, { density: 144 }).resize(SIZE, SIZE).png().toBuffer()
  return payload.create({
    collection: "media",
    // A copy each: with S3, the storage plugin marks the context it's given, and a shared one
    // would leave every file after the first out of the bucket.
    context: { ...context },
    data: { alt: `Cartoon ${name}` },
    file: {
      // Timestamped so a second seed never meets the first one's filename.
      name: `avatar-${name}-${Date.now()}.png`,
      data,
      mimetype: "image/png",
      size: data.byteLength,
    },
  })
}

/** Uploads every drawing to Media, and answers each by its name. */
export async function createDemoAvatars(
  payload: Payload,
  context: Record<string, unknown> = {},
): Promise<Record<DemoAvatar, Media>> {
  const uploads = DEMO_AVATARS.map(
    async (name) => [name, await uploadDemoAvatar(payload, name, context)] as const,
  )
  return Object.fromEntries(await Promise.all(uploads)) as Record<DemoAvatar, Media>
}

/**
 * Puts each drawing in a deployed site's Media once, for its test accounts to pick from. Each
 * has its own key, so one that fails is retried alone, and one added later still arrives.
 */
export async function seedDemoAvatars(payload: Payload): Promise<SeedOutcome[]> {
  const outcomes: SeedOutcome[] = []
  for (const name of DEMO_AVATARS) {
    outcomes.push(
      await seedOnce(payload, "media", `demo-avatar-${name}`, {
        exists: async () => false,
        create: () => uploadDemoAvatar(payload, name, { disableRevalidate: true }),
      }),
    )
  }
  return outcomes
}
