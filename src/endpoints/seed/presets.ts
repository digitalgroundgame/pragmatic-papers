import type { Config, Field } from "payload"

import { isBeta, registeredPlugins } from "@/utilities/registerPlugin"

/**
 * What the local seed makes. `full`: every example and every switch on. `stable`: the same
 * content with every beta switch off (experiments and plugins flagged `beta`), so the site
 * looks as it will once nothing in beta is on. `fresh`: only what a deploy seeds on a new site
 * (starter pages as drafts, achievements, help docs) plus the seeded accounts, switches at
 * their defaults.
 */
export const SEED_PRESETS = ["full", "stable", "fresh"] as const
export type SeedPreset = (typeof SEED_PRESETS)[number]

export const isSeedPreset = (value: string): value is SeedPreset =>
  (SEED_PRESETS as readonly string[]).includes(value)

/** A preset named on the command line or in a request; `full` when none is. */
export function parseSeedPreset(value: string | null | undefined): SeedPreset {
  if (!value) return "full"
  if (isSeedPreset(value)) return value
  throw new Error(`Unknown seed preset "${value}": use ${SEED_PRESETS.join(", ")}`)
}

interface Switch {
  name: string
  beta: boolean
  defaultValue: boolean
}

export interface SeedSwitches {
  experiments: Record<string, boolean>
  plugins: Record<string, boolean>
}

/** The Settings global's experiment switches, leaving out the hidden ones nothing reads. */
export function experimentSwitches(config: Pick<Config, "globals">): Switch[] {
  const settings = config.globals?.find((global) => global.slug === "site-settings")
  const group = settings?.fields.find(
    (field): field is Extract<Field, { type: "group" }> =>
      field.type === "group" && "name" in field && field.name === "experiments",
  )
  return (group?.fields ?? []).flatMap((field) =>
    field.type === "checkbox" && !field.admin?.hidden
      ? [
          {
            name: field.name,
            beta: Boolean((field.custom as { beta?: unknown } | undefined)?.beta),
            defaultValue: field.defaultValue === true,
          },
        ]
      : [],
  )
}

/** Every plugin switch on System → Plugins. */
export function pluginSwitches(config: Pick<Config, "custom">): Switch[] {
  return registeredPlugins(config).flatMap((plugin) =>
    plugin.switch
      ? [{ name: plugin.slug, beta: isBeta(plugin), defaultValue: plugin.switch.defaultValue }]
      : [],
  )
}

/** Each switch's value under a preset, read from the config so a new switch needs no edit here. */
export function seedSwitches(
  config: Pick<Config, "globals" | "custom">,
  preset: SeedPreset,
): SeedSwitches {
  const value = ({ beta, defaultValue }: Switch): boolean =>
    preset === "full" ? true : preset === "stable" ? !beta : defaultValue
  const values = (switches: Switch[]) =>
    Object.fromEntries(switches.map((entry) => [entry.name, value(entry)]))
  return {
    experiments: values(experimentSwitches(config)),
    plugins: values(pluginSwitches(config)),
  }
}
