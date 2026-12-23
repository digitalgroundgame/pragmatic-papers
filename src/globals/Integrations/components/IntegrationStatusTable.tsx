import { Pill } from "@payloadcms/ui/elements/Pill"

import { AdminMuted, AdminTable } from "@/components/AdminTable"
import type { IntegrationStatus } from "@/integrations"

function Variables({ names }: { names: string[] }): React.ReactNode {
  return names.map((name, i) => (
    <span key={name}>
      {i > 0 && ", "}
      <code>{name}</code>
    </span>
  ))
}

/**
 * Whether each connection works in this environment, and which variables it's missing. Only
 * names: the statuses never carry a value.
 */
export function IntegrationStatusTable({
  statuses,
}: {
  statuses: IntegrationStatus[]
}): React.ReactNode {
  return (
    <AdminTable caption="Connections in this environment">
      <thead>
        <tr>
          <th scope="col">Connection</th>
          <th scope="col">Status</th>
          <th scope="col">To set in the hosting environment</th>
        </tr>
      </thead>
      <tbody>
        {statuses.map((status) => (
          <tr key={status.id}>
            <td>
              <strong>{status.label}</strong>
              <div>
                <AdminMuted>
                  <code>{status.target}</code>
                </AdminMuted>
              </div>
            </td>
            <td>
              <Pill pillStyle={status.configured ? "success" : "warning"} size="small">
                {status.configured ? "Connected" : "Not connected"}
              </Pill>
            </td>
            <td>
              {status.missing.length > 0 && (
                <div>
                  Required: <Variables names={status.missing} />
                </div>
              )}
              {status.unset.length > 0 && (
                <div>
                  <AdminMuted>
                    Optional: <Variables names={status.unset} />
                  </AdminMuted>
                </div>
              )}
              {status.missing.length === 0 && status.unset.length === 0 && (
                <AdminMuted>Nothing</AdminMuted>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </AdminTable>
  )
}
