import type { Access, Config, Field, FieldAccess, GlobalSlug, TabsField } from "payload"

export interface SettingsTab {
  /** The group in the global that holds the tab's fields. */
  name: string
  label: string
  /** Who sees and changes the tab. Everyone else's reads of the global leave it out. */
  access: Access
  fields: Field[]
}

/** An access rule as a field's: only a plain yes counts, since a field can't be filtered. */
const fieldAccess =
  (access: Access): FieldAccess =>
  async ({ req }) =>
    (await access({ req })) === true

/**
 * Adds a plugin's settings to a global as a tab, which the global needs a `tabs` field for. A
 * global anyone can read keeps the tab to `access`; code reading with `overrideAccess` sees it.
 */
export function addSettingsTab(config: Config, slug: GlobalSlug, tab: SettingsTab): Config {
  const global = config.globals?.find((entry) => entry.slug === slug)
  const tabs = global?.fields.find((field): field is TabsField => field.type === "tabs")
  if (!global || !tabs) {
    throw new Error(`The ${tab.label} settings need a global "${slug}" with a tabs field.`)
  }
  const access = fieldAccess(tab.access)
  const withTab: TabsField = {
    ...tabs,
    tabs: [
      ...tabs.tabs,
      {
        label: tab.label,
        fields: [
          {
            name: tab.name,
            type: "group",
            label: false,
            access: { read: access, update: access },
            fields: tab.fields,
          },
        ],
      },
    ],
  }
  return {
    ...config,
    globals: config.globals!.map((entry) =>
      entry === global
        ? {
            ...global,
            fields: global.fields.map((field) => (field === tabs ? withTab : field)),
          }
        : entry,
    ),
  }
}
