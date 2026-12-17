import type { CountryField } from "@payloadcms/plugin-form-builder/types"
import type { Control } from "react-hook-form"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import React from "react"
import { Controller } from "react-hook-form"

import { FormField, useFormField } from "../FormField"
import { countryOptions } from "./options"

export const Country: React.FC<
  CountryField & {
    control: Control
  }
> = ({ name, control, label, required, width }) => {
  const formField = useFormField(name)
  return (
    <FormField field={formField} label={label} required={required} width={width}>
      <Controller
        control={control}
        defaultValue=""
        name={name}
        render={({ field: { onChange, value } }) => {
          return (
            <Select
              items={countryOptions}
              onValueChange={(val) => onChange(val)}
              value={value ?? null}
            >
              <SelectTrigger className="w-full" {...formField.controlProps}>
                <SelectValue placeholder={label} />
              </SelectTrigger>
              <SelectContent aria-label={label || name}>
                {/* eslint-disable-next-line @typescript-eslint/no-shadow */}
                {countryOptions.map(({ label, value }) => {
                  return (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
          )
        }}
        rules={{ required }}
      />
    </FormField>
  )
}
