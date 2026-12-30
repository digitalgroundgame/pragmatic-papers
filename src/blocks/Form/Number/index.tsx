import type { TextField } from "@payloadcms/plugin-form-builder/types"
import type { FieldValues, UseFormRegister } from "react-hook-form"

import { Input } from "@/components/ui/input"
import React from "react"

import { FormField, useFormField } from "../FormField"

export const Number: React.FC<
  TextField & {
    register: UseFormRegister<FieldValues>
  }
> = ({ name, defaultValue, label, register, required, width }) => {
  const field = useFormField(name)
  return (
    <FormField field={field} label={label} required={required} width={width}>
      <Input
        defaultValue={defaultValue}
        type="number"
        {...register(name, { required })}
        {...field.controlProps}
      />
    </FormField>
  )
}
