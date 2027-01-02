import {
  AwardIcon,
  BadgeCheckIcon,
  BookOpenIcon,
  CompassIcon,
  HeadphonesIcon,
  LibraryIcon,
  type LucideIcon,
  MailCheckIcon,
  MedalIcon,
  MessageCircleIcon,
} from "lucide-react"

export interface AchievementIcon {
  icon: LucideIcon
  className: string
}

/** Each starter achievement's icon, by its key, beside comments and on the account page alike. */
export const ACHIEVEMENT_ICONS = {
  vouched: { icon: BadgeCheckIcon, className: "text-blue-500 dark:text-blue-400" },
  verified: { icon: MailCheckIcon, className: "text-emerald-600 dark:text-emerald-400" },
  "early-member": { icon: MedalIcon, className: "text-rose-600 dark:text-rose-400" },
  "first-article": { icon: BookOpenIcon, className: "text-indigo-600 dark:text-indigo-400" },
  listener: { icon: HeadphonesIcon, className: "text-teal-600 dark:text-teal-400" },
  "first-comment": { icon: MessageCircleIcon, className: "text-sky-600 dark:text-sky-400" },
  "cover-to-cover": { icon: LibraryIcon, className: "text-amber-600 dark:text-amber-400" },
  explorer: { icon: CompassIcon, className: "text-fuchsia-600 dark:text-fuchsia-400" },
} satisfies Record<string, AchievementIcon>

/** For one editors made, which has no key, until it has a look of its own. */
export const OTHER_ACHIEVEMENT: AchievementIcon = {
  icon: AwardIcon,
  className: "text-violet-600 dark:text-violet-400",
}

const isStarter = (key: string): key is keyof typeof ACHIEVEMENT_ICONS =>
  Object.hasOwn(ACHIEVEMENT_ICONS, key)

export const achievementIcon = (key: string | null): AchievementIcon =>
  key !== null && isStarter(key) ? ACHIEVEMENT_ICONS[key] : OTHER_ACHIEVEMENT
