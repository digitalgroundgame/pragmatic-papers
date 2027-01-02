import type { Config } from "payload"

import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import { integrationStatus, listmonkServer } from "@/integrations"
import { ssoOptions } from "@/plugins/signIn"
import { type DeclaredPrivacy, declarePrivacy } from "@/utilities/privacy"

/**
 * What the site's own code and the services it uses collect, for the parts that aren't plugins.
 * When one becomes a plugin, its entry moves to that plugin's manifest.
 */
export const SITE_PRIVACY: readonly DeclaredPrivacy[] = [
  {
    slug: "google-analytics",
    name: "Google Analytics",
    enabled: () => Boolean(process.env.GOOGLE_ANALYTICS_ID),
    privacy: {
      readers: [
        {
          data: "How you use the site",
          purpose:
            "The pages you open, how you got here, your rough location, and your browser and device, so we know what people read.",
          stored: "Collected and kept by Google. Our staff see the totals, not who you are.",
          kept: "For as long as our Google Analytics account is set to keep it.",
          control:
            "Block or clear its cookies in your browser, or use Google's opt-out add-on or an ad blocker.",
        },
      ],
      storage: [
        {
          name: "_ga, _ga_*",
          purpose: "Google Analytics cookies that tell one visitor from another.",
          lasts: "2 years",
        },
      ],
    },
  },
  {
    // Written for every member, whatever the Achievements switch says.
    slug: "memberships",
    name: "Early members",
    enabled: ssoOptions.enabled,
    privacy: {
      readers: [
        {
          data: "Whether you joined early",
          purpose:
            "We note the first members to make an account, in order, for an achievement they can be given.",
          stored: "Kept in our database.",
          kept: "For good, so nobody later takes the place. When you delete your account, the record stays without your name.",
          control: "Deleting your account takes your name off it.",
        },
      ],
      storage: [
        {
          name: "pp-visit-day",
          purpose: "Remembers that today's visit was sent, while you're signed in.",
          lasts: "Until you clear your browser's data",
        },
      ],
    },
  },
  {
    slug: "reader-cards",
    name: "Your card",
    enabled: (payload) => experimentOn({ payload }, "cardDesigner"),
    privacy: {
      readers: [
        {
          data: "The card you design",
          purpose:
            "Its background, or the paper, foil and stamps you pick, and which totals and pins it shows, so your card looks the way you left it.",
          stored: "Kept in our database.",
          kept: "Until you change it or delete your account.",
          control: "Change it or remove it on your account page.",
        },
        {
          data: "The card pieces you've been given or have earned",
          purpose: "So you can use them on your card.",
          stored:
            "Kept in our database, with when you got each one and why. Our admins can see it.",
          kept: "Until you delete your account.",
          control: "Deleting your account deletes the list.",
        },
      ],
    },
  },
  {
    slug: "newsletter",
    name: "Newsletter",
    enabled: () => integrationStatus(listmonkServer).configured,
    privacy: {
      readers: [
        {
          data: "Your email address, if you subscribe",
          purpose:
            "To send you the newsletter. When you sign up, Cloudflare checks that you're not a bot, and gets your IP address to do it.",
          stored:
            "Kept in Listmonk, the mailing list software we run. Our admins can see who subscribes.",
          kept: "Until you ask us to delete it. Unsubscribing stops the emails.",
          control:
            "Use the unsubscribe link in any newsletter, or your account page if you're signed in.",
        },
      ],
      storage: [
        {
          name: "pp-newsletter-popup",
          purpose: "Remembers that you closed the newsletter popup or already subscribe.",
          lasts: "Until you clear your browser's data",
        },
      ],
    },
  },
  {
    slug: "cloudflare",
    name: "Cloudflare",
    privacy: {
      readers: [
        {
          data: "Your connection to the site",
          purpose:
            "Every page reaches you through Cloudflare, which sees your IP address, your browser and the page you asked for. It uses them to deliver the page, block attacks and measure how fast pages load.",
          stored: "Handled by Cloudflare. Our admins can see its reports.",
          kept: "For as long as Cloudflare keeps its logs.",
          control: "The site can't be reached without it.",
        },
      ],
    },
  },
  {
    slug: "social-embeds",
    name: "Embedded posts and videos",
    privacy: {
      readers: [
        {
          data: "Your visit, on pages with an embed",
          purpose:
            "Some articles show posts or videos from X, YouTube, Reddit, Bluesky or TikTok. They load from that service, which sees your IP address and the page or site you're on, and may set its own cookies.",
          stored: "Kept by that service, under its own privacy policy. We don't get any of it.",
          kept: "That service decides.",
          control: "Block third-party cookies in your browser, or use a content blocker.",
        },
      ],
    },
  },
  {
    slug: "site",
    name: "The site",
    privacy: {
      storage: [
        {
          name: "theme",
          purpose: "Remembers whether you chose light or dark.",
          lasts: "Until you clear your browser's data",
        },
        {
          name: "pp-campaigns-answers",
          purpose:
            "Remembers which of our messages you've closed or answered, so they don't keep coming back.",
          lasts: "Until you clear your browser's data",
        },
        {
          name: "pp-snow-stopped",
          purpose: "Keeps the holiday snow off once you turn it off.",
          lasts: "Until you turn it back on or clear your browser's data",
        },
        {
          name: "pp-ticker-paused",
          purpose: "Keeps the ticker paused once you pause it.",
          lasts: "Until you play it again or clear your browser's data",
        },
        {
          name: "pp-seen-*",
          purpose: "Remembers which new features you've seen, so their dots go away.",
          lasts: "Until you clear your browser's data",
        },
        {
          name: "pp-whip-count-*",
          purpose: "Keeps the picks you make on a whip count.",
          lasts: "Until you reset them or clear your browser's data",
        },
        {
          name: "payload-token",
          purpose: "Keeps staff logged in to the admin, after an email and password login.",
          lasts: "2 hours after you were last active",
        },
        {
          name: "payload-theme, payload-lng",
          purpose: "Remember the admin's light or dark mode and language.",
          lasts: "Up to a year",
        },
        {
          name: "__prerender_bypass",
          purpose: "Shows staff drafts while they preview a page.",
          lasts: "Until you leave the preview or close the browser",
        },
        {
          name: "pp-admin-bar-shown",
          purpose: "Makes room for the staff toolbar while you're logged in as staff.",
          lasts: "Until you log out",
        },
      ],
    },
  },
]

/** A Payload plugin that adds the site's own declarations to the ones plugins make. */
export const sitePrivacy = (config: Config): Config => SITE_PRIVACY.reduce(declarePrivacy, config)
