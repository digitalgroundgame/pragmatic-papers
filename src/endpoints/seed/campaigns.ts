import type { Payload, RequestContext } from "payload"

import {
  ALL_SECTIONS,
  DEFAULT_COOLDOWN_DAYS,
  DEFAULT_DELAY_SECONDS,
} from "@/collections/Campaigns/options"

const popup = {
  sections: ALL_SECTIONS,
  delay: DEFAULT_DELAY_SECONDS,
  cooldown: DEFAULT_COOLDOWN_DAYS,
}

/** One popup for readers who aren't signed in, and one for those who are. */
export async function createCampaigns(payload: Payload, context: RequestContext): Promise<void> {
  await payload.create({
    collection: "campaigns",
    context,
    data: {
      name: "Newsletter sign-up",
      shows: "newsletter",
      audience: "signedOut",
      popup,
      _status: "published",
    },
  })
  await payload.create({
    collection: "campaigns",
    context,
    data: {
      name: "Library card",
      shows: "message",
      audience: "signedIn",
      message: {
        heading: "Make your library card yours",
        text: "Pick its paper, its border and the seals on it. Your card is on your account page.",
        button: { type: "custom", url: "/account", label: "Design your card" },
      },
      popup,
      _status: "published",
    },
  })
}
