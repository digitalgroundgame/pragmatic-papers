import { DELETE_MEDIA_IN_USE } from "@/collections/Media/hooks/protectPublishedMedia"
import { seedRandomRankings } from "@/jobs/updateRecommendations/logic"
import type { Media, User } from "@/payload-types"
import { syncRepoDocs } from "@/plugins/docs/syncRepoDocs"
import { readerAchievements } from "@/plugins/readerAchievements"
import { revalidatePath } from "next/cache"
import type { Payload } from "payload"
import { createArticle, getWriterOrThrow, validateWriters } from "./articles"
import { createBannerBlocksArticle } from "./features/banners"
import { createCodeBlocksArticle } from "./features/code-blocks"
import { createCollectionGridHomePage } from "./features/collection-grid"
import { createFootnotesArticle } from "./features/footnotes"
import { createMoCongressionalMapsArticle } from "./features/interactive-maps"
import { createFederalCourtsInteractive } from "./features/interactives"
import { createMathBlocksArticle } from "./features/math-blocks"
import { createMediaCollageArticle } from "./features/media-collage"
import { createNarrationDemoArticle } from "./features/narration-demo"
import { createRichTextShowcaseArticle } from "./features/rich-text-showcase"
import { createLegacySocialEmbedArticle, createSocialEmbedArticle } from "./features/social-embeds"
import { createTableOfContentsArticle } from "./features/table-of-contents"
import { createTimelineArticle } from "./features/timeline"
import { createWhipCountArticle } from "./features/whip-count"
import { createStockMedia } from "./media"
import { createMenus } from "./menus"
import { createPages } from "./pages"
import { createLoremIpsumContent, generateLoremIspumSentence } from "./richtext"
import { createTopics } from "./topics"
import { createUsers } from "./users"
import { createVolumes } from "./volumes"
import { createCommentThread, createWorkflowArticles } from "./workflow"

interface SeedContext {
  media: Media[]
  admin: User
  chiefEditor: User
  editor: User
  writers: User[]
  narrator: User
  member: User
  topics: number[]
  volume1Articles: number[]
  volume2Articles: number[]
  featureArticles: number[]
  mapArticles: number[]
}

export const seed = async (
  payload: Payload,
  onProgress?: (message: string, step: number, total: number) => void,
  context: Record<string, unknown> = {},
): Promise<void> => {
  const ctx = {} as SeedContext

  const titleToSlug = (title: string) =>
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")

  const steps: { name: string; fn: () => Promise<void> }[] = [
    {
      name: "Clearing existing data...",
      fn: async () => {
        await payload.delete({
          collection: "users",
          context,
          where: {
            email: {
              in: [
                "admin@example.com",
                "chiefeditor@example.com",
                "editor@example.com",
                ...Array.from({ length: 22 }, (_, i) => `writer${i + 1}@example.com`),
                "narrator@example.com",
                "member@example.com",
              ],
            },
          },
        })
        await payload.updateGlobal({
          slug: "article-recommendations",
          context,
          data: { rankings: [] },
        })
        // Comments and scheduled publishes point at articles, so they go first.
        await payload.delete({ collection: "comments", context, overrideAccess: true, where: {} })
        await payload.delete({
          collection: "payload-jobs",
          context,
          where: { taskSlug: { equals: "schedulePublish" } },
        })
        // `trash: true` takes what's in the trash too, which a delete otherwise leaves.
        await payload.delete({ collection: "articles", context, trash: true, where: {} })
        await payload.delete({ collection: "volumes", context, trash: true, where: {} })
        await payload.delete({ collection: "topics", context, trash: true, where: {} })
        await payload.delete({ collection: "map-assets", context, where: {} })
        await payload.delete({ collection: "pages", context, trash: true, where: {} })
        await payload.delete({ collection: "forms", context, where: {} })
        await payload.delete({ collection: "form-submissions", context, where: {} })
        // Snapshots point at their interactive, so they go first.
        await payload.delete({ collection: "interactive-snapshots", context, where: {} })
        await payload.delete({ collection: "interactives", context, where: {} })
        await payload.delete({ collection: "docs", context, where: {} })
        // Last, once the content that uses it is gone. The flag also clears media
        // that content the seed doesn't own (a real user's profile image) still uses,
        // which the delete would otherwise skip without saying so.
        await payload.delete({
          collection: "media",
          context: { ...context, [DELETE_MEDIA_IN_USE]: true },
          trash: true,
          where: {},
        })
      },
    },
    {
      name: "Uploading media...",
      fn: async () => {
        ctx.media = await createStockMedia(payload)
      },
    },
    {
      name: "Creating users...",
      fn: async () => {
        const { admin, chiefEditor, editor, writers, narrator, member } = await createUsers(
          payload,
          ctx.media,
        )
        ctx.admin = admin
        ctx.chiefEditor = chiefEditor
        ctx.editor = editor
        ctx.writers = writers
        ctx.narrator = narrator
        ctx.member = member
        validateWriters([writers[0]!, writers[1]!])
        if (!context.disableRevalidate) {
          revalidatePath("/contributors")
          revalidatePath("/(frontend)/contributors/[slug]", "page")
        }
      },
    },
    {
      name: "Creating topics...",
      fn: async () => {
        const topics = await createTopics(payload, undefined, context)
        ctx.topics = topics.map((topic) => topic.id)
      },
    },
    {
      name: "Creating Volume 1 articles...",
      fn: async () => {
        const writers = ctx.writers.slice(0, 10)
        ctx.volume1Articles = []
        // 0 Politics, 1 Memes, 2 Cognitive Science, 3 Philosophy, 4 Ethics, 5 Epistemology,
        // 6 Neuroscience, 7 Digital Culture, 8 Social Media, 9 Identity, 10 Humor
        const volume1TopicSets: number[][] = [
          [ctx.topics[4]!, ctx.topics[3]!, ctx.topics[0]!], // Trolley Problem: Ethics, Philosophy, Politics
          [ctx.topics[6]!, ctx.topics[3]!, ctx.topics[2]!], // Free Will: Neuroscience, Philosophy, Cognitive Science
          [ctx.topics[8]!, ctx.topics[3]!, ctx.topics[7]!], // Plato's Cave: Social Media, Philosophy, Digital Culture
          [ctx.topics[3]!, ctx.topics[9]!, ctx.topics[2]!], // Ship of Theseus: Philosophy, Identity, Cognitive Science
          [ctx.topics[4]!, ctx.topics[3]!, ctx.topics[0]!], // Beauvoir: Ethics, Philosophy, Politics
          [ctx.topics[5]!, ctx.topics[3]!, ctx.topics[0]!], // Epistemic Injustice: Epistemology, Philosophy, Politics
          [ctx.topics[2]!, ctx.topics[6]!, ctx.topics[3]!], // Cognitive Bias: Cognitive Science, Neuroscience, Philosophy
          [ctx.topics[7]!, ctx.topics[8]!, ctx.topics[3]!], // Digital Identity: Digital Culture, Social Media, Philosophy
          [ctx.topics[0]!, ctx.topics[4]!, ctx.topics[5]!], // Voting Theory: Politics, Ethics, Epistemology
          [ctx.topics[2]!, ctx.topics[9]!, ctx.topics[7]!], // Learning Styles: Cognitive Science, Identity, Digital Culture
        ]
        const volume1Titles = [
          "The Trolley Problem Revisited: Moral Intuition in the Age of Autonomous Vehicles",
          "Free Will and Determinism: Can Neuroscience Settle the Debate?",
          "Plato's Cave in the Digital Age: Social Media as Manufactured Reality",
          "The Ship of Theseus and Personal Identity: Who Are You After a Decade?",
          "Simone de Beauvoir's Ethics of Ambiguity and the Modern Workplace",
          "Epistemic Injustice: Why Some Voices Are Silenced in Public Discourse",
          "Cognitive Biases in the Age of Algorithmic Decision Making",
          "Digital Identity and the Fragmentation of Self in Online Spaces",
          "Voting Theory and the Mathematics of Democratic Representation",
          "Learning Styles: Myth or Reality in Educational Psychology",
        ]
        for (let i = 0; i < volume1Titles.length; i++) {
          const title = volume1Titles[i]!
          const article = await createArticle(
            payload,
            {
              title,
              content: createLoremIpsumContent(Math.floor(Math.random() * 8) + 3),
              authors: [getWriterOrThrow(writers, i).id],
              topics: volume1TopicSets[i]!,
              slug: titleToSlug(title),
              heroImage: ctx.media[i % ctx.media.length]?.id,
              meta: {
                title,
                description: generateLoremIspumSentence(),
                image: ctx.media[i % ctx.media.length]?.id,
              },
            },
            context,
          )
          ctx.volume1Articles.push(article.id)
        }
      },
    },
    {
      name: "Creating Volume 2 articles...",
      fn: async () => {
        const writers = ctx.writers.slice(10, 16)
        ctx.volume2Articles = []
        const volume2TopicSets: number[][] = [
          [ctx.topics[1]!, ctx.topics[2]!, ctx.topics[7]!], // Dawkins vs Blackmore: Memes, Cognitive Science, Digital Culture
          [ctx.topics[1]!, ctx.topics[7]!, ctx.topics[8]!, ctx.topics[10]!], // Irony as Ideology: Memes, Digital Culture, Social Media, Humor
          [ctx.topics[1]!, ctx.topics[7]!], // Half-Life of Virality: Memes, Digital Culture
          [ctx.topics[7]!, ctx.topics[8]!, ctx.topics[10]!], // Meme Culture: Digital Culture, Social Media, Humor
          [ctx.topics[1]!, ctx.topics[2]!, ctx.topics[8]!], // Memetic Engineering: Memes, Cognitive Science, Social Media
          [ctx.topics[7]!, ctx.topics[9]!, ctx.topics[8]!], // Online Persona: Digital Culture, Identity, Social Media
        ]
        const volume2Titles = [
          "Dawkins vs. Blackmore: What Counts as a Meme in the Attention Economy?",
          "Irony as Ideology: How the Internet Weaponised Humour",
          "The Half-Life of Virality: Why Memes Die and What Survives",
          "Meme Culture and the Evolution of Internet Folklore",
          "Memetic Engineering: Designing Ideas That Spread",
          "The Online Persona: Performance and Authenticity in Digital Spaces",
        ]
        for (let i = 0; i < volume2Titles.length; i++) {
          const title = volume2Titles[i]!
          const article = await createArticle(
            payload,
            {
              title,
              content: createLoremIpsumContent(Math.floor(Math.random() * 8) + 3),
              authors: [getWriterOrThrow(writers, i).id],
              topics: volume2TopicSets[i]!,
              slug: titleToSlug(title),
              heroImage: ctx.media[i % ctx.media.length]?.id,
              meta: {
                title,
                description: generateLoremIspumSentence(),
                image: ctx.media[i % ctx.media.length]?.id,
              },
            },
            context,
          )
          ctx.volume2Articles.push(article.id)
        }
      },
    },
    {
      name: "Creating feature articles...",
      fn: async () => {
        ctx.featureArticles = []
        ctx.featureArticles.push(
          await createRichTextShowcaseArticle(
            payload,
            [ctx.writers[0]!, ctx.writers[1]!],
            ctx.media,
            [ctx.topics[3]!, ctx.topics[4]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          // Four authors against the byline's three slots, so the dev seed has
          // somewhere to see the collapsed state — two names and a remainder,
          // two faces and a "+2" — without hand-editing an article first. The
          // first four writers draw four different profile images (see
          // generateWriterData: `media[index % 4]`), so the faces stay distinct.
          await createFootnotesArticle(
            payload,
            [ctx.writers[0]!, ctx.writers[1]!, ctx.writers[2]!, ctx.writers[3]!],
            ctx.media,
            ctx.volume1Articles[0]!,
            [ctx.topics[0]!, ctx.topics[3]!, ctx.topics[4]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createSocialEmbedArticle(
            payload,
            ctx.writers[0]!,
            ctx.media,
            [ctx.topics[0]!, ctx.topics[1]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createLegacySocialEmbedArticle(
            payload,
            ctx.writers[0]!,
            ctx.media,
            [ctx.topics[0]!, ctx.topics[1]!, ctx.topics[10]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createMediaCollageArticle(
            payload,
            ctx.writers[0]!,
            ctx.media,
            [ctx.topics[3]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createMathBlocksArticle(
            payload,
            [ctx.writers[0]!, ctx.writers[1]!],
            ctx.media,
            [ctx.topics[2]!, ctx.topics[3]!, ctx.topics[5]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createTimelineArticle(
            payload,
            [ctx.writers[0]!, ctx.writers[1]!],
            ctx.media,
            [ctx.topics[3]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createNarrationDemoArticle(
            payload,
            ctx.writers[0]!,
            ctx.narrator,
            ctx.media,
            [ctx.topics[3]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createBannerBlocksArticle(
            payload,
            [ctx.writers[0]!, ctx.writers[1]!],
            ctx.media,
            [ctx.topics[3]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createCodeBlocksArticle(
            payload,
            [ctx.writers[0]!, ctx.writers[1]!],
            ctx.media,
            [ctx.topics[2]!, ctx.topics[7]!],
            context,
          ),
        )
        ctx.featureArticles.push(
          await createTableOfContentsArticle(
            payload,
            [ctx.writers[0]!],
            ctx.media,
            [ctx.topics[3]!, ctx.topics[7]!],
            context,
          ),
        )
        // Creates the whip count it links to as well.
        ctx.featureArticles.push(
          await createWhipCountArticle(
            payload,
            [ctx.writers[0]!],
            ctx.media,
            [ctx.topics[3]!],
            context,
          ),
        )
      },
    },
    {
      name: "Creating articles at each step of publishing...",
      fn: async () => {
        await createWorkflowArticles(
          payload,
          { writer: ctx.writers[0]!, coWriter: ctx.writers[1]! },
          context,
        )
      },
    },
    {
      name: "Starting a comment thread...",
      fn: async () => {
        // On the footnotes article, whose first credited writer is writer1.
        await createCommentThread(
          payload,
          { articleId: ctx.featureArticles[1]!, reader: ctx.member, writer: ctx.writers[0]! },
          context,
        )
      },
    },
    {
      name: "Creating map articles...",
      fn: async () => {
        ctx.mapArticles = []
        ctx.mapArticles.push(
          await createMoCongressionalMapsArticle(
            payload,
            [ctx.writers[0]!],
            ctx.media,
            [ctx.topics[0]!],
            context,
          ),
        )
      },
    },
    {
      // The Federal Courts drilldown is an interactive page, not an article: its data is
      // synced from the tracker and versioned, so it outlives any one piece of writing.
      name: "Creating interactives...",
      fn: async () => {
        // With COURT_TRACKER_GITHUB_TOKEN set this reads every judge from upstream's newest
        // release; without it, the trimmed fixture.
        await createFederalCourtsInteractive(payload, context, undefined, { live: true })
      },
    },
    {
      name: "Creating volumes...",
      fn: async () => {
        await createVolumes(
          payload,
          [
            {
              volumeNumber: 1,
              title: "Volume 1: Foundations of Philosophy",
              description:
                "A comprehensive collection of foundational philosophy papers covering various topics.",
              editorsNoteContent:
                "This inaugural volume brings together six groundbreaking papers that lay the foundation for future research.",
              articleIds: ctx.volume1Articles,
            },
            {
              volumeNumber: 2,
              title: "Volume 2: Advanced Studies in Memes",
              description:
                "A focused collection of three in-depth research papers exploring advanced topics in memes.",
              editorsNoteContent:
                "This volume presents three comprehensive studies that push the boundaries of current research in memes.",
              articleIds: ctx.volume2Articles,
            },
            {
              volumeNumber: 3,
              title: "Volume 3: Feature Demonstrations",
              description:
                "A collection of articles demonstrating the platform's feature set, including footnotes, social embeds, media collages, and audio narration.",
              editorsNoteContent:
                "This volume showcases the full range of content features available to authors on Pragmatic Papers.",
              articleIds: ctx.featureArticles,
            },
            {
              volumeNumber: 4,
              title: "Volume 4: Interactive Maps",
              description:
                "A collection of articles featuring interactive election and district maps built with the Interactive Map block.",
              editorsNoteContent:
                "This volume demonstrates the Interactive Map block across a range of electoral and geographic datasets.",
              articleIds: ctx.mapArticles,
            },
          ],
          ctx.media,
          context,
        )
      },
    },
    {
      name: "Creating pages & menus...",
      fn: async () => {
        await createCollectionGridHomePage(
          payload,
          ctx.volume1Articles,
          ctx.volume2Articles,
          ctx.featureArticles,
          ctx.media.map((m) => m.id),
          context,
        )
        const homePage = await payload
          .find({ collection: "pages", where: { slug: { equals: "home" } }, limit: 1 })
          .then((res) => res.docs[0]!)
        const {
          aboutPage,
          articlesPage,
          contactPage,
          privacyPolicyPage,
          termsOfUsePage,
          volumesPage,
        } = await createPages(
          payload,
          {
            chiefEditorIds: [ctx.chiefEditor.id],
            editorIds: [ctx.editor.id],
            writerIds: [ctx.writers[0]!.id, ctx.writers[1]!.id],
          },
          ctx.media.map((m) => m.id),
          context,
        )
        await createMenus(
          payload,
          {
            homePage,
            aboutPage,
            articlesPage,
            contactPage,
            privacyPolicyPage,
            termsOfUsePage,
            volumesPage,
          },
          context,
        )
      },
    },
    {
      name: "Enabling experiments...",
      fn: async () => {
        // Local dev shows every beta feature; staging and production switch
        // theirs on in the admin.
        await payload.updateGlobal({
          slug: "site-settings",
          context,
          data: {
            experiments: {
              newsreel: true,
              pageTransitions: true,
              staffDashboard: true,
              interactives: true,
              tableOfContents: true,
            },
          },
        })
        // And every beta plugin's switch on System → Plugins.
        await payload.updateGlobal({
          slug: "plugins",
          context,
          data: {
            switches: {
              docs: true,
              notifications: true,
              tours: true,
              sso: true,
              comments: true,
              achievements: true,
              invites: true,
            },
          },
        })
      },
    },
    {
      name: "Creating achievements...",
      fn: async () => {
        // The ones a deploy creates once per site: Verified (given by hand), Early member and
        // Email verified.
        await readerAchievements.seed(payload)
      },
    },
    {
      name: "Loading help docs...",
      fn: async () => {
        // The Markdown in src/docs/, published and synced, as a deploy syncs it.
        await syncRepoDocs(payload, { localSeed: true })
      },
    },
    {
      name: "Seeding article recommendations...",
      fn: async () => {
        await seedRandomRankings(payload)
      },
    },
  ]

  for (let i = 0; i < steps.length; i++) {
    const { name, fn } = steps[i]!
    onProgress?.(name, i + 1, steps.length)
    try {
      await fn()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`Seed step "${name}" failed: ${message}`, { cause: err })
    }
  }
}
