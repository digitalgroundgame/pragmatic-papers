import { Pill } from "@payloadcms/ui/elements/Pill"
import type { ComponentType } from "react"

import { AdminMuted, AdminTable } from "@/components/AdminTable"

import type { PluginRow } from "./load"
import { PluginSwitch } from "./PluginSwitch"
import "./PluginsTable.css"

/** What a plugin without a switch shows on hover over its disabled one. */
const FIXED = {
  on: "Always on: this plugin has no switch.",
  off: "Switched off in code.",
  unknown: "Couldn't read whether it's on.",
} as const

/** A switchable plugin's switch, bound to the form (`PluginSwitchField` in the admin). */
export type SwitchFieldComponent = ComponentType<{
  name: string
  path: string
  status: PluginRow["status"]
}>

function Status({
  plugin,
  SwitchField,
}: {
  plugin: PluginRow
  SwitchField: SwitchFieldComponent
}): React.ReactNode {
  if (plugin.switchPath)
    return <SwitchField name={plugin.name} path={plugin.switchPath} status={plugin.status} />
  return (
    <span className="plugins-table__status">
      <PluginSwitch
        name={plugin.name}
        checked={plugin.status === "on"}
        disabled
        title={
          plugin.switchedIn && plugin.status !== "unknown"
            ? `Switched on and off in ${plugin.switchedIn}.`
            : FIXED[plugin.status]
        }
      />
      {plugin.switchedIn && <AdminMuted>In {plugin.switchedIn}</AdminMuted>}
      {plugin.status === "unknown" && <AdminMuted>Couldn&apos;t read</AdminMuted>}
    </span>
  )
}

function Pages({ pages }: { pages: PluginRow["pages"] }): React.ReactNode {
  if (pages.length === 0) return <AdminMuted>None</AdminMuted>
  return (
    <ul className="plugins-table__pages">
      {pages.map((page) => (
        <li key={page.label}>
          {page.href ? (
            <a href={page.href}>{page.label}</a>
          ) : (
            <AdminMuted>{page.label} (hidden)</AdminMuted>
          )}
        </li>
      ))}
    </ul>
  )
}

/**
 * The installed Payload plugins, in the order they run: where each comes from, whether it's on
 * here, and the admin pages that hold its collections and settings. A plugin that offers a switch
 * shows it in its Status cell, bound to the form through `SwitchField`; any other shows a disabled
 * one in the position it's in.
 */
export function PluginsTable({
  plugins,
  SwitchField,
}: {
  plugins: PluginRow[]
  SwitchField: SwitchFieldComponent
}): React.ReactNode {
  return (
    <div className="plugins-table">
      <AdminTable caption="Installed plugins">
        <thead>
          <tr>
            <th scope="col">Plugin</th>
            <th scope="col">Status</th>
            <th scope="col">In the admin</th>
          </tr>
        </thead>
        <tbody>
          {plugins.map((plugin) => (
            <tr key={plugin.name}>
              <th scope="row">
                <span className="plugins-table__name">
                  <strong>{plugin.name}</strong>
                  {plugin.beta && (
                    <Pill pillStyle="light-gray" size="small">
                      Beta
                    </Pill>
                  )}
                </span>
                <div>
                  <AdminMuted>
                    <code>{plugin.source}</code>
                  </AdminMuted>
                </div>
                <p className="plugins-table__description">{plugin.description}</p>
              </th>
              <td>
                <Status plugin={plugin} SwitchField={SwitchField} />
              </td>
              <td>
                <Pages pages={plugin.pages} />
              </td>
            </tr>
          ))}
        </tbody>
      </AdminTable>
      <p>
        <AdminMuted>
          Switch a plugin off and save, and it stops at once, without a deploy. Its data stays.
        </AdminMuted>
      </p>
    </div>
  )
}
