"use client"

import { type Form } from "@/payload-types"
import { useRouter } from "next/navigation"
import React, { useId, useState } from "react"
import { type FieldValues, FormProvider, type SubmitHandler, useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { getClientURL } from "@/utilities/getURL"
import { fields } from "./fields"
import { FormIdScope } from "./FormField"

interface FormBlockClientProps {
  form: Form
  /**
   * The Payload block instance's id, unique per block on a page. It prefixes
   * the form's and every field's ids; without one (story fixtures) the block
   * scopes itself with `useId()`.
   */
  blockId?: string | null
  /** Server-rendered intro rich text, or null when the block has none. */
  intro?: React.ReactNode
  /** Server-rendered confirmation rich text, shown after a successful submit. */
  confirmation?: React.ReactNode
  /** Server-rendered `message` fields, keyed by their position in the form. */
  messages?: Record<number, React.ReactNode>
}

interface SubmitError {
  message: string
  status?: string
}

/** Posts the form's answers; returns what went wrong, or nothing when they were saved. */
async function submitForm(form: Form["id"], data: FieldValues): Promise<SubmitError | undefined> {
  const submissionData = Object.entries(data).map(([name, value]) => ({
    field: name,
    value,
  }))
  try {
    const req = await fetch(`${getClientURL()}/api/form-submissions`, {
      body: JSON.stringify({ form, submissionData }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    })
    const res = await req.json()
    if (req.status >= 400) {
      return {
        message: res.errors?.[0]?.message || "Internal Server Error",
        status: res.status,
      }
    }
  } catch (err) {
    console.warn(err)
    return { message: "Something went wrong." }
  }
}

export const FormBlockClient: React.FC<FormBlockClientProps> = ({
  form,
  blockId,
  intro,
  confirmation,
  messages,
}) => {
  const [isLoading, setIsLoading] = useState(false)
  const [hasSubmitted, setHasSubmitted] = useState<boolean>()
  const [error, setError] = useState<SubmitError | undefined>()
  const router = useRouter()
  const ownScope = useId()
  const scope = blockId || ownScope
  const formId = scope
  const formMethods = useForm()

  const { control, handleSubmit, register } = formMethods

  const { id, confirmationType, redirect, submitButtonLabel } = form

  const onSubmit: SubmitHandler<FieldValues> = async (data) => {
    setError(undefined)
    // delay loading indicator by 1s
    const loadingTimerID = setTimeout(() => {
      setIsLoading(true)
    }, 1000)

    const failed = await submitForm(id, data)
    clearTimeout(loadingTimerID)
    setIsLoading(false)
    if (failed) {
      setError(failed)
      return
    }

    setHasSubmitted(true)
    if (confirmationType === "redirect" && redirect?.url) router.push(redirect.url)
  }

  return (
    <div className="container lg:max-w-3xl">
      {intro && !hasSubmitted && intro}
      <div className="rounded-sm border p-4 lg:p-6">
        <FormProvider {...formMethods}>
          <FormIdScope value={scope}>
            {!isLoading && hasSubmitted && confirmation}
            {isLoading && !hasSubmitted && <p>Loading, please wait...</p>}
            {error && <div>{`${error.status || "500"}: ${error.message || ""}`}</div>}
            {!hasSubmitted && (
              <form id={formId} onSubmit={handleSubmit(onSubmit)}>
                <div className="mb-4 last:mb-0">
                  {typeof form === "object" &&
                    form.fields &&
                    form.fields?.map((field, index) => {
                      // Message fields are static copy, rendered on the server.
                      if (field.blockType === "message") {
                        const message = messages?.[index]
                        return message ? (
                          <div className="mb-6 last:mb-0" key={index}>
                            {message}
                          </div>
                        ) : null
                      }

                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const Field: React.FC<any> = fields?.[field.blockType as keyof typeof fields]
                      if (Field) {
                        return (
                          <div className="mb-6 last:mb-0" key={index}>
                            <Field
                              form={form}
                              {...field}
                              {...formMethods}
                              control={control}
                              register={register}
                            />
                          </div>
                        )
                      }
                      return null
                    })}
                </div>

                <Button form={formId} type="submit" variant="default">
                  {submitButtonLabel}
                </Button>
              </form>
            )}
          </FormIdScope>
        </FormProvider>
      </div>
    </div>
  )
}
