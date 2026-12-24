import { CheckboxField } from "@payloadcms/ui"
import type { CheckboxFieldServerProps } from "payload"
import React from "react"

import type { ResolvedLikesConfig } from "../types"

/**
 * A choice about likes, rendered only while they're switched on. Hiding it doesn't touch the
 * value, which stays in the form and is saved as it was.
 */
export async function AllowLikesField({
  clientField,
  enabled,
  path,
  payload,
  permissions,
  readOnly,
  schemaPath,
}: Pick<
  CheckboxFieldServerProps,
  "clientField" | "path" | "payload" | "permissions" | "readOnly" | "schemaPath"
> & {
  enabled: ResolvedLikesConfig["enabled"]
}): Promise<React.ReactElement | null> {
  if (!(await enabled(payload))) return null
  return (
    <CheckboxField
      field={clientField}
      path={path}
      permissions={permissions}
      readOnly={readOnly}
      schemaPath={schemaPath}
    />
  )
}
