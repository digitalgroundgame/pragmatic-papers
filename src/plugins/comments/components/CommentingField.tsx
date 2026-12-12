import { SelectField } from "@payloadcms/ui"
import type { SelectFieldServerProps } from "payload"
import React from "react"

import type { ResolvedCommentsConfig } from "../types"

/**
 * An article's Comments choice in the sidebar, rendered only while comments are switched on.
 * Hiding it doesn't touch the value: it stays in the form and is saved as it was, so switching
 * comments back on finds each article as it was left.
 */
export async function CommentingField({
  clientField,
  enabled,
  path,
  payload,
  permissions,
  readOnly,
  schemaPath,
}: Pick<
  SelectFieldServerProps,
  "clientField" | "path" | "payload" | "permissions" | "readOnly" | "schemaPath"
> & {
  enabled: ResolvedCommentsConfig["enabled"]
}): Promise<React.ReactElement | null> {
  if (!(await enabled({ payload }))) return null
  return (
    <SelectField
      field={clientField}
      path={path}
      permissions={permissions}
      readOnly={readOnly}
      schemaPath={schemaPath}
    />
  )
}
