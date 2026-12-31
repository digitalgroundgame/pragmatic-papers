import type { Config, Payload } from "payload"
import { convertLexicalToPlaintext } from "@payloadcms/richtext-lexical/plaintext"
import { beforeAll, describe, expect, it } from "vitest"

import { SEED_KEY, SORT_KEY } from "@/components/Comments/useCommentOrder"
import { plugins } from "@/plugins"
import { ssoOptions } from "@/plugins/signIn"
import { createRichText } from "@/utilities/lexical"
import { type DeclaredPrivacy, declaredPrivacy } from "@/utilities/privacy"

import { SITE_PRIVACY } from "@/sitePrivacy"
import { privacyPolicyBody, privacyPolicyPage } from "../privacyPolicy"

const text = (declared: DeclaredPrivacy[]): string =>
  convertLexicalToPlaintext({ data: createRichText(privacyPolicyBody(declared)) })

const dataUse = (data: string) => ({
  data,
  purpose: `${data} purpose.`,
  stored: `${data} stored.`,
  kept: `${data} kept.`,
  control: `${data} control.`,
})

const polls: DeclaredPrivacy = {
  slug: "polls",
  name: "Polls",
  privacy: {
    readers: [dataUse("Votes")],
    staff: [dataUse("Drafts")],
    storage: [{ name: "pp-poll", purpose: "Remembers your vote.", lasts: "30 days" }],
  },
}

describe("privacyPolicyBody", () => {
  it("says what, where, how long and what the reader can do, for readers then staff", () => {
    const body = text([polls])
    for (const part of [
      "Votes purpose.",
      "Where: Votes stored.",
      "How long: Votes kept.",
      "Your choices: Votes control.",
      "pp-poll: Remembers your vote. Lasts: 30 days.",
    ]) {
      expect(body).toContain(part)
    }
    expect(body.indexOf("Drafts purpose.")).toBeGreaterThan(
      body.indexOf("If you work on The Pragmatic Papers"),
    )
  })

  it("heads a section with what readers call the feature", () => {
    const body = text([{ ...polls, name: "SSO", privacy: { ...polls.privacy, title: "Accounts" } }])
    expect(body).toContain("Accounts")
    expect(body).not.toContain("SSO")
  })

  it("leaves out a plugin that collects nothing, and headings with nothing under them", () => {
    const body = text([{ slug: "seo", name: "SEO", privacy: {} }])
    expect(body).not.toContain("SEO")
    expect(body).not.toContain("What we collect")
    expect(body).toContain("Write this before publishing")
  })
})

describe("privacyPolicyPage", () => {
  it("covers only the plugins that are on", async () => {
    const custom = {
      privacy: [
        { ...polls, enabled: async () => true },
        { slug: "likes", name: "Likes", privacy: { readers: [dataUse("Likes")] }, enabled: false },
      ],
    }
    const page = await privacyPolicyPage({ config: { custom } } as unknown as Payload)

    expect(page).toMatchObject({ slug: "privacy-policy", generateSlug: false })
    const layout = JSON.stringify(page.layout)
    expect(layout).toContain("Votes purpose.")
    expect(layout).not.toContain("Likes purpose.")
  })
})

describe("the site's plugins", () => {
  let declared: DeclaredPrivacy[]
  beforeAll(async () => {
    let config = {
      collections: ["articles", "pages", "volumes", "topics", "interactives", "categories"].map(
        (slug) => ({ slug, fields: [] }),
      ),
      globals: [{ slug: "site-settings", fields: [{ type: "tabs", tabs: [] }] }],
    } as unknown as Config
    for (const plugin of plugins) config = await plugin(config)
    declared = declaredPrivacy(config)
  })

  it("that collect something declare it", () => {
    expect(declared.map(({ slug }) => slug)).toEqual([
      "plugin-form-builder",
      "notifications",
      "tours",
      "sso",
      "comments",
      "achievements",
      "likes",
      "invites",
    ])
  })

  it("name every key and cookie of ours pp-feature-setting", () => {
    // Payload, Google and the theme choose their own.
    const others = /^(theme|_ga|payload-|__prerender)/
    const names = [...declared, ...SITE_PRIVACY]
      .flatMap(({ privacy }) => privacy.storage ?? [])
      .map(({ name }) => name)
      .filter((name) => !others.test(name))
    expect(names).toContain("pp-comments-sort")
    for (const name of names) expect(name).toMatch(/^pp-[a-z]+(-[a-z]+)*(-\*)?$/)
  })

  it("say how long a sign-in really lasts", () => {
    const days = `${(ssoOptions.sessionSeconds ?? 0) / 86400} days`
    const sso = declared.find(({ slug }) => slug === "sso")
    expect(sso?.privacy.storage?.map(({ lasts }) => lasts)).toEqual([days, days, days])
    expect(JSON.stringify(sso?.privacy.readers)).toContain(`A sign-in lasts ${days}.`)
  })

  it("name the localStorage keys the components really use", () => {
    const names = declared.flatMap(({ privacy }) => privacy.storage ?? []).map(({ name }) => name)
    expect(names).toEqual(expect.arrayContaining([SORT_KEY, SEED_KEY]))
  })
})
