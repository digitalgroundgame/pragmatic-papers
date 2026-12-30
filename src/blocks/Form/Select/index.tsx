import type { SelectField } from "@payloadcms/plugin-form-builder/types"
import type { Control } from "react-hook-form"

import {
  Select as SelectComponent,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import React from "react"
import { Controller } from "react-hook-form"

import { FormField, useFormField } from "../FormField"

export const Select: React.FC<
  SelectField & {
    control: Control
  }
> = ({ name, control, label, options, required, width, defaultValue }) => {
  const formField = useFormField(name)
  return (
    <FormField field={formField} label={label} required={required} width={width}>
      <Controller
        control={control}
        defaultValue={defaultValue}
        name={name}
        render={({ field: { onChange, value } }) => {
          return (
            <SelectComponent
              items={options}
              onValueChange={(val) => onChange(val)}
              value={value ?? null}
            >
              <SelectTrigger className="w-full" {...formField.controlProps}>
                <SelectValue placeholder={label} />
              </SelectTrigger>
              <SelectContent aria-label={label || name}>
                {/* eslint-disable-next-line @typescript-eslint/no-shadow */}
                {options.map(({ label, value }) => {
                  return (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </SelectComponent>
          )
        }}
        rules={{ required }}
      />
    </FormField>
  )
}
