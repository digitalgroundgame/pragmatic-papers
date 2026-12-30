import type { CheckboxField } from "@payloadcms/plugin-form-builder/types"
import type { FieldValues, UseFormRegister } from "react-hook-form"

import { useFormContext } from "react-hook-form"

import { Checkbox as CheckboxUi } from "@/components/ui/checkbox"
import React from "react"

import { FormField, useFormField } from "../FormField"

export const Checkbox: React.FC<
  CheckboxField & {
    register: UseFormRegister<FieldValues>
  }
> = ({ name, defaultValue, label, register, required, width }) => {
  const field = useFormField(name)
  const props = register(name, { required: required })
  const { setValue } = useFormContext()

  return (
    <FormField
      field={field}
      label={label}
      orientation="horizontal"
      required={required}
      width={width}
    >
      <CheckboxUi
        defaultChecked={defaultValue}
        {...props}
        {...field.controlProps}
        onCheckedChange={(checked) => {
          setValue(props.name, checked)
        }}
      />
    </FormField>
  )
}
