"use client"

import * as React from "react"
import { useFormContext } from "react-hook-form"

import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field"

/**
 * The prefix every control and error id in one Form block starts with, so two
 * forms on a page that share a field name (or the same form embedded twice)
 * never point a label or `aria-describedby` into the other one.
 * `FormBlockClient` provides it; a field rendered outside one scopes itself.
 */
export const FormIdScope = React.createContext<string | null>(null)

export interface FormFieldIds {
  name: string
  controlId: string
  errorId: string
  /** The validation message, or undefined while the field is valid. */
  error?: string
  /** Spread onto the control: its id, plus `aria-invalid` / `aria-describedby` once it fails. */
  controlProps: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }
}

export const useFormField = (name: string): FormFieldIds => {
  const scope = React.useContext(FormIdScope)
  const ownScope = React.useId()
  const {
    formState: { errors },
  } = useFormContext()

  // `field-` and `error-` keep every id distinct from the form's own (the bare
  // scope) and from each other, whatever names an editor gives the fields.
  const prefix = scope ?? ownScope
  const controlId = `${prefix}-field-${name}`
  const errorId = `${prefix}-error-${name}`
  const fieldError = errors[name]
  const error = fieldError
    ? (fieldError.message as string | undefined) || "This field is required"
    : undefined

  return {
    name,
    controlId,
    errorId,
    error,
    controlProps: error
      ? { id: controlId, "aria-describedby": errorId, "aria-invalid": true }
      : { id: controlId },
  }
}

/**
 * One field of the Form block on shadcn's `Field`: the label (with the
 * required marker), the control passed as children, and the error. A
 * horizontal field (the checkbox) puts the control first and stacks the label
 * over the error beside it.
 */
export const FormField: React.FC<{
  field: FormFieldIds
  label?: string | null
  required?: boolean | null
  width?: number | string | null
  orientation?: "vertical" | "horizontal"
  children: React.ReactNode
}> = ({ field, label, required, width, orientation = "vertical", children }) => {
  const fieldLabel = (
    <FieldLabel htmlFor={field.controlId}>
      {label}
      {required && (
        <span className="required">
          * <span className="sr-only">(required)</span>
        </span>
      )}
    </FieldLabel>
  )
  const fieldError = field.error ? <FieldError id={field.errorId}>{field.error}</FieldError> : null

  return (
    <Field
      data-invalid={field.error ? true : undefined}
      orientation={orientation}
      style={width ? { maxWidth: `${width}%` } : undefined}
    >
      {orientation === "horizontal" ? (
        <>
          {children}
          <FieldContent>
            {fieldLabel}
            {fieldError}
          </FieldContent>
        </>
      ) : (
        <>
          {fieldLabel}
          {children}
          {fieldError}
        </>
      )}
    </Field>
  )
}
