import type { Config, Field, GroupField } from "payload"

const isExperiments = (field: Field): field is GroupField =>
  field.type === "group" && "name" in field && field.name === "experiments"

/** The Settings global's `experiments` group, read from the config. */
export function experimentsGroup(config: Pick<Config, "globals">): GroupField | undefined {
  const settings = config.globals?.find((global) => global.slug === "site-settings")
  return settings?.fields
    .flatMap((field) => (field.type === "tabs" ? field.tabs.flatMap((tab) => tab.fields) : [field]))
    .find(isExperiments)
}
