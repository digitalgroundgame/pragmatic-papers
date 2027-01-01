import type { OwnCard } from "@/components/CampaignPopup/ownCard"

import { STAND_INS } from "./cardPieces"

/** What the site knows about one reader, as their card shows it. */
export const ownCard: OwnCard = {
  account: {
    name: "Morgan Reader",
    email: "reader@example.com",
    image: "/seed-fixtures/avatars/owl.svg",
    joinedAt: "2026-03-14T12:00:00.000Z",
    role: null,
    settings: {},
    choices: {},
    managedInAdmin: false,
  },
  reading: {
    articlesRead: 48,
    volumesRead: 3,
    daysVisited: 31,
    currentStreak: 4,
    longestStreak: 9,
    volumes: [],
    next: null,
    recent: [],
  },
  achievements: {
    achievements: [
      {
        key: "1",
        label: "Early member",
        description: "One of the first readers to join.",
        starter: "early-member",
        badge: null,
        earnedAt: "2026-03-14T12:00:00.000Z",
      },
    ],
  },
  pieces: STAND_INS,
}
