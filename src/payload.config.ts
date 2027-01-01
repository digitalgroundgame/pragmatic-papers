import { isAdmin } from "@/access/roles"
import { Suggestions } from "@/collections/Suggestions"
import { Articles } from "@/collections/Articles"
import { Campaigns } from "@/collections/Campaigns"
import { CardPieces } from "@/collections/CardPieces"
import { OwnedPieces } from "@/collections/OwnedPieces"
import { ReaderCards } from "@/collections/ReaderCards"
import { Categories } from "@/collections/Categories"
import { Interactives } from "@/collections/Interactives"
import { InteractiveSnapshots } from "@/collections/InteractiveSnapshots"
import { MapAssets } from "@/collections/MapAssets"
import { Media } from "@/collections/Media"
import { Merch } from "@/collections/Merch"
import { Pages } from "@/collections/Pages"
import { Topics } from "@/collections/Topics"
import { Users } from "@/collections/Users"
import { Volumes } from "@/collections/Volumes"
import { Webhooks } from "@/collections/Webhooks"
import { dashboard } from "@/dashboard/config"
import { defaultLexical } from "@/fields/defaultLexical"
import { Footer } from "@/Footer/config"
import { ArticleRecommendations } from "@/globals/ArticleRecommendations/config"
import { Integrations } from "@/globals/Integrations/config"
import { featureTabs } from "@/components/AdminFeatureTabs/featureTabs"
import { Panel } from "@/blocks/Panel/config"
import { Newsletter } from "@/globals/Newsletter/config"
import { retiredSettings } from "@/globals/retiredSettings"
import { Plugins } from "@/globals/Plugins/config"
import { pluginSwitches } from "@/globals/Plugins/pluginSwitches"
import { newsletterSubscriptionEndpoints } from "@/endpoints/newsletter/subscription"
import { readerCardEndpoints } from "@/endpoints/readerCard"
import { SiteSettings } from "@/globals/SiteSettings/config"
import { siteNameOf } from "@/globals/SiteSettings/siteNameOf"
import { Header } from "@/Header/config"
import { integrationStatus, siteEmail } from "@/integrations"
import { cloudflareEmailAdapter } from "@/integrations/cloudflare"
import { canRunJobs } from "@/jobs/access"
import { syncInteractiveDataTask } from "@/jobs/syncInteractiveData"
import { syncShopifyProductsTask } from "@/jobs/syncShopifyProducts"
import { updateRecommendationsTask } from "@/jobs/updateRecommendations"
import { plugins } from "@/plugins"
import { searchVectorAfterSchemaInit } from "@/plugins/searchVector"
import { ssoAfterSchemaInit } from "@/plugins/sso"
import { articleViewsAfterSchemaInit } from "@/collections/Articles/stats/views/schema"
import { sentryPayloadPlugin, skipPluginErrorsInPino } from "@/sentryPayload"
import { sitePrivacy } from "@/sitePrivacy"
import { getSiteURL } from "@/utilities/getURL"
import { describePlugin } from "@/utilities/registerPlugin"
import { migrations } from "@/migrations"
import { type PostgresAdapter, postgresAdapter } from "@payloadcms/db-postgres"
import path from "path"
import pretty from "pino-pretty"
import { buildConfig, type SharpDependency } from "payload"
import sharp from "@/cloudflare/sharp"
import { fileURLToPath } from "url"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  logger: {
    options: {
      level: process.env.PAYLOAD_LOG_LEVEL || "info",
      hooks: { logMethod: skipPluginErrorsInPino },
    },
    destination: pretty({
      colorize: process.stdout.isTTY,
      translateTime: "SYS:HH:MM:ss",
      ignore: "pid,hostname",
      sync: true,
    }),
  },
  admin: {
    // The header's account picture: profile image, saved avatar, initials.
    avatar: { Component: "@/collections/Users/components/AdminAvatar#AdminAvatar" },
    components: {
      // The `BeforeLogin` component renders a message that you see while logging into your admin panel.
      // Feel free to delete this at any time. Simply remove the line below and the import `BeforeLogin` statement on line 15.
      beforeLogin: ["@/components/BeforeLogin"],
      beforeDashboard: [
        "@/components/BeforeDashboard",
        "@/dashboard/ViewSwitch#DashboardViewSwitch",
      ],
      graphics: {
        Icon: "@/components/Logo/icons/PaperIcon#PaperIconAdmin",
        Logo: "@/components/Logo/icons/LogomarkIcon#LogomarkIcon",
      },
      providers: [
        "@/providers/MathJaxProvider#MathJaxProviderRoot",
        "@/components/AdminBar/AdminBarHintProvider#AdminBarHintProvider",
      ],
    },
    dashboard,
    meta: {
      title: "Dashboard",
      description: "The Pragmatic Papers Admin Dashboard",
      icons: [
        {
          rel: "icon",
          type: "image/png",
          url: "/favicon.svg",
        },
      ],
      titleSuffix: " | The Pragmatic Papers CMS",
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    user: Users.slug,
    livePreview: {
      breakpoints: [
        {
          label: "Mobile",
          name: "mobile",
          width: 375,
          height: 667,
        },
        {
          label: "Tablet",
          name: "tablet",
          width: 768,
          height: 1024,
        },
        {
          label: "Desktop",
          name: "desktop",
          width: 1440,
          height: 900,
        },
      ],
    },
  },
  // This config helps us configure global or default features that the other editors can inherit
  editor: defaultLexical,
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URI,
      // Notice a connection the server dropped while idle instead of finding out on the
      // next query. (No connectionTimeoutMillis: pg-pool also applies it to queries waiting
      // for a free client, which would turn a busy pool into failed requests.)
      keepAlive: true,
      // A Cloudflare Worker can't reuse a socket opened during another request, so in one,
      // give each query a fresh connection (Hyperdrive pools them for us).
      ...(globalThis.navigator?.userAgent === "Cloudflare-Workers" && { maxUses: 1 }),
      // `next build` prerenders pages in several workers, each with its own pool, while
      // the live container keeps its connections. Production's database sits behind
      // Supabase's session-mode pooler, which refuses clients past its pool size, so cap
      // each build worker at a few connections rather than node-postgres's default 10.
      ...(process.env.NEXT_PHASE === "phase-production-build" && { max: 3 }),
    },
    // prevent schema push in prod/test for static schema determinism and noise reduction
    push: process.env.NODE_ENV === "development",
    // Images built in GitHub Actions (dockerfiles/PragmaticPapers.ci.Dockerfile) never
    // touch the real database while building, so they migrate when Payload starts (Payload
    // only does under NODE_ENV=production). Coolify's builds run `payload migrate` instead.
    prodMigrations: process.env.BUILT_WITHOUT_DATABASE === "true" ? migrations : undefined,
    afterSchemaInit: [
      searchVectorAfterSchemaInit,
      ssoAfterSchemaInit(),
      articleViewsAfterSchemaInit,
    ],
  }),
  /**
   * The admin saves a document as multipart, and busboy — which parses it — truncates any
   * field over 1 MiB rather than refusing it, so Payload was handed half a JSON document and
   * `JSON.parse` failed on the cut ("Unterminated string at position 1048515"). An interactive
   * snapshot carries the researcher's whole feed in one field, which is past that on its own.
   * Raised to 32 MB: the ceiling is only there to stop a runaway request, and ours are known.
   */
  bodyParser: { limits: { fieldSize: 32 * 1024 * 1024 } },
  onInit: async (payload) => {
    // When the database server closes a connection sitting idle in the pool (a restart,
    // an admin_shutdown), node-postgres drops the client and emits "error" on the pool.
    // Payload only listens on the one client it holds, so with no listener here the event
    // is thrown as an uncaught exception. The pool opens a new connection on the next
    // query, so a warning is all it needs. Commands that skip connecting
    // (`disableDBConnect`) have no pool yet.
    const { pool } = payload.db as unknown as Partial<PostgresAdapter>
    pool?.on("error", (err) => {
      payload.logger.warn({ err }, "Postgres closed an idle connection")
    })
  },
  collections: [
    // The admin sidebar lists groups in the order their first entry appears here.
    Articles,
    Volumes,
    Topics,
    Media,
    Suggestions,
    CardPieces,
    Pages,
    Campaigns,
    Interactives,
    InteractiveSnapshots,
    MapAssets,
    Merch,
    Users,
    ReaderCards,
    OwnedPieces,
    Webhooks,
    Categories,
  ],
  cors: [getSiteURL()].filter(Boolean),
  // Payload takes its login cookie from any origin while this list is empty. SameSite=Lax
  // keeps other sites from sending the cookie, but staging and every PR preview are
  // subdomains of the same site, so a page on one could post to another as whoever is
  // signed in there. With the list set, a request that names another origin is anonymous.
  // The admin has to be used on SERVER_URL's hostname.
  csrf: [getSiteURL()].filter(Boolean),
  // Unset, Payload writes each email to the log instead (local dev, PR previews).
  email: integrationStatus(siteEmail).configured
    ? cloudflareEmailAdapter(siteEmail, siteNameOf)
    : undefined,
  globals: [
    Header,
    Footer,
    SiteSettings,
    Integrations,
    Newsletter,
    Plugins,
    ArticleRecommendations,
    ...retiredSettings,
  ],
  // Blocks used in more than one place, defined once and referenced by slug
  // (`blockReferences`): the panels of every aside.
  blocks: [Panel],
  // Nothing here reads Payload's GraphQL API (the site and admin use the Local and REST
  // APIs), and its errors reach `afterError` with their status nested on `originalError`,
  // which the Sentry plugin reads as a 500: anyone could fill Sentry from /api/graphql.
  graphQL: { disable: true },
  plugins: [
    ...plugins,
    describePlugin(sentryPayloadPlugin, {
      slug: "plugin-sentry",
      manifest: {
        name: "Sentry",
        source: "@payloadcms/plugin-sentry",
        description:
          "Reports the errors Payload answers with a 5xx to Sentry, with the signed-in user.",
        privacy: {
          title: "Error reports",
          readers: [
            {
              data: "Errors you run into, and how fast pages load",
              purpose:
                "The page's address, your browser and device, what went wrong and sometimes your IP address, so we can fix it.",
              stored:
                "Kept by Sentry, the service we use to track errors. Our developers can see it.",
              kept: "Until Sentry deletes the report, which it does on its own schedule.",
              control: "Ask us to delete it.",
            },
          ],
          staff: [
            {
              data: "Who hit an error in the admin",
              purpose:
                "Your account's ID, email address and IP address, sent with a report of the error so we can fix it.",
              stored:
                "Kept by Sentry, the service we use to track errors. Our developers can see it.",
              kept: "Until Sentry deletes the report, which it does on its own schedule.",
              control: "Ask an admin to delete it.",
            },
          ],
        },
      },
    }),
    sitePrivacy,
    pluginSwitches(),
    featureTabs([
      ["comments", "comment-violations"],
      ["interactives", "interactive-snapshots"],
    ]),
  ],
  secret: process.env.PAYLOAD_SECRET,
  sharp: sharp as unknown as SharpDependency,
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  endpoints: [
    ...newsletterSubscriptionEndpoints,
    ...readerCardEndpoints,
    {
      path: "/health",
      method: "get",
      handler: async () => {
        return Response.json({
          status: "ok",
          timestamp: new Date().toISOString(),
        })
      },
    },
    {
      path: "/article-recommendations/run",
      method: "post",
      handler: async (req) => {
        if (!isAdmin(req.user)) {
          return Response.json({ error: "Unauthorized" }, { status: 401 })
        }
        const job = await req.payload.jobs.queue({
          task: "updateRecommendations",
          input: {},
        })
        const result = await req.payload.jobs.runByID({ id: job.id })
        return Response.json({ jobId: job.id, result })
      },
    },
  ],
  jobs: {
    access: {
      run: canRunJobs,
    },
    autoRun: [{ cron: "*/5 * * * *", queue: "default" }],
    tasks: [updateRecommendationsTask, syncShopifyProductsTask, syncInteractiveDataTask],
  },
})
