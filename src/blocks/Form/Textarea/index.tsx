import type { TextField } from "@payloadcms/plugin-form-builder/types"
import type { FieldValues, UseFormRegister } from "react-hook-form"

import { Textarea as TextAreaComponent } from "@/components/ui/textarea"
import React from "react"

import { FormField, useFormField } from "../FormField"

export const Textarea: React.FC<
  TextField & {
    register: UseFormRegister<FieldValues>
    rows?: number
  }
> = ({ name, defaultValue, label, register, required, rows = 3, width }) => {
  const field = useFormField(name)
  return (
    <FormField field={field} label={label} required={required} width={width}>
      <TextAreaComponent
        defaultValue={defaultValue}
        rows={rows}
        {...field.controlProps}
        {...register(name, { required: required })}
      />
    </FormField>
  )
}
