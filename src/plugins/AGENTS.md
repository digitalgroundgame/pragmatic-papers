# Plugins

## Our plugins

A feature that could be published one day lives in `src/plugins/<name>/`, shaped like
Payload's own plugins so it can be lifted out without a rewrite:

- `index.ts` exports `<name>Plugin`, and nothing else the app needs. It's made with
  `registerPlugin({ slug, order, manifest, plugin })` (`@/utilities/registerPlugin`): Payload's
  `definePlugin` descriptor plus a `manifest` (name, source, description, `switch`), so
  `<name>Plugin(options)` carries Payload's `slug` and `options`, and its `plugin` gets the
  options and the other plugins (`plugins`). When Payload covers what the manifest does, drop
  that key. The manifest is fixed facts about the plugin; what a site decides goes in options.
  It lists the plugin on the admin's **System → Plugins** page. A package that doesn't describe
  itself is wrapped with `describePlugin` where `src/plugins/index.ts` installs it.
- The manifest's optional `privacy` says what the plugin collects about readers and staff, and what it
  stores in their browser (`src/utilities/privacy.ts`), in sentences readers will see; one that
  collects nothing leaves it out. The privacy policy's first draft is built from what's
  switched on (`privacyPolicyPage`, `src/collections/Pages/starterPages/`), so change the entry
  with the code that changes what's collected. A plugin made with Payload's own `definePlugin`
  declares the same thing by returning `declarePrivacy(config, {...})`. What isn't a plugin
  (Google Analytics, the newsletter, embeds, the site's own `localStorage`) is declared in
  `src/sitePrivacy.ts` until it becomes one.
- Every plugin takes `enabled` (checked at runtime; `isPluginOn` reads it) and `disabled`
  (`SitePluginOptions`). Switching a plugin off stops its behavior; its schema stays.
- A plugin that checks `enabled` on each request offers a `switch` in its manifest:
  `pluginSwitches` (`src/globals/Plugins/`) gives it a checkbox on System → Plugins named for
  its slug (a camelCase one), `src/plugins/index.ts` passes `pluginSwitch("<slug>")` as its
  `enabled`, and routes outside the plugin gate on `isPluginEnabled("<slug>")`. A beta's switch
  starts off (`defaultValue: false`), and its manifest says `beta: { info }`: System → Plugins
  badges it, and the site marks what it adds for readers with a flask, `<BetaBadge feature="<slug>" />`
  (`src/components/BetaBadge`) beside the heading, whose tooltip shows `info` (Likes has no heading,
  so no flask). An experiment
  does the same with `beta` on its `experimentField`. The layout reads every beta once from the
  config (`getBetaFeatures`, `src/data/betaFeatures.ts`) and hands it to the page, so a flask
  needs no wiring and renders nothing once the feature graduates. When it graduates, delete its
  `beta` and flip the switch's default rather than deleting the switch. This replaces an experiment in Settings for a
  feature that's a plugin; anything else stays an experiment.
- Settings an admin changes while the site runs (thresholds, limits, rules) go in the plugin's
  own global, in the System group (the comments plugin's **Comment settings**), never as fields
  on Settings or Plugins: a plugin can't depend on the host's globals, and a global of its own
  gets its own access (moderators read Comment settings; Settings is admin-only) and its own save
  hooks (saving Settings clears Next's whole cache and the edge). A plugin with nothing for an
  admin to change has no global: what the site decides goes in options, and on or off is its
  switch. Settings (`site-settings`) keeps the experiments and site-wide values no one feature
  owns; a feature that already has a global (Header's ticker, Integrations) keeps its settings
  there.
- A feature has one entry in the sidebar and on the dashboard. One that keeps several collections
  is listed in `featureTabs` (`src/payload.config.ts`): its first collection keeps the entry, and
  the rest are tabs above the lists (Comments and Violations).
- `types.ts` holds `<Name>PluginConfig`, extending `SitePluginOptions`. Options have defaults,
  and `disabled: true` leaves the schema in place (so migrations don't change) but turns the
  behavior off.
- `collections/`, `hooks/`, `endpoints/` and `components/` as the plugin needs them. Admin
  components are referenced by path through `exports/client.ts` and `exports/rsc.ts`, so
  the import map paths survive a move into a package.
- Whatever is this app's comes in through the options: preview paths, access and roles,
  blocks and fields, side effects like `purgeEdgeCache` (as a callback). Payload comes from
  `req.payload` or the `payload` a hook is handed, never `@/data/payload`.
- `@/utilities` may be imported directly: it would ship alongside as a shared package.

ESLint enforces the import rules for every folder under `src/plugins/` (`eslint.config.mjs`).
