"use client"

import { TextField, useConfig, useField, useFormFields } from "@payloadcms/ui"
import type { TextFieldClientComponent } from "payload"
import React, { useEffect, useEffectEvent, useRef } from "react"

interface Reference {
  relationTo: string
  value: number | string | { id: number | string }
}

/** The path of a field beside `path` in the same group (`menu.0.link.label` → `menu.0.link.reference`). */
export function siblingPath(path: string, name: string): string {
  const dot = path.lastIndexOf(".")
  return dot === -1 ? name : `${path.slice(0, dot)}.${name}`
}

/** A stable key for the chosen document, or `null` when none is chosen. */
export function referenceKey(reference: unknown): string | null {
  if (!reference || typeof reference !== "object") return null
  const { relationTo, value } = reference as Partial<Reference>
  const id = typeof value === "object" && value !== null ? value.id : value
  if (!relationTo || id === undefined || id === null || id === "") return null
  return `${relationTo}:${id}`
}

/**
 * The label to set once a document is picked, or `undefined` to leave it alone. An editor's
 * own label is kept; an empty one, or one this field filled in for the previous document, is
 * replaced with the new document's title.
 */
export function nextLabel(
  current: string | null | undefined,
  lastFilled: string | undefined,
  title: string | undefined,
): string | undefined {
  if (!title) return undefined
  if (current && current !== lastFilled) return undefined
  return current === title ? undefined : title
}

/**
 * A link's Label: picking a document to link to fills it with the document's title, so a menu
 * item doesn't render as an empty link. Custom URLs have no title, so they leave it alone.
 */
export const LinkLabelField: TextFieldClientComponent = (props) => {
  const { path } = props
  const { value: label, setValue } = useField<string>({ path })
  const type = useFormFields(([fields]) => fields[siblingPath(path, "type")]?.value)
  const reference = useFormFields(([fields]) => fields[siblingPath(path, "reference")]?.value) as
    Reference | undefined
  const { config, getEntityConfig } = useConfig()

  const key = type === "reference" ? referenceKey(reference) : null
  // The document the form opened with: only a new pick fills the label, so opening a saved
  // link never edits it (or marks the form changed).
  const initialKey = useRef(key)
  const lastFilled = useRef<string | undefined>(undefined)

  const fill = useEffectEvent((title: string | undefined) => {
    const next = nextLabel(label, lastFilled.current, title)
    if (next === undefined) return
    lastFilled.current = next
    setValue(next)
  })

  const relationTo = key ? reference?.relationTo : undefined
  const id = key ? key.slice(key.indexOf(":") + 1) : undefined
  const titleField = relationTo
    ? getEntityConfig({ collectionSlug: relationTo })?.admin?.useAsTitle
    : undefined
  const api = `${config.serverURL}${config.routes.api}`

  useEffect(() => {
    if (!key || key === initialKey.current || !relationTo || !titleField) return
    initialKey.current = null

    const controller = new AbortController()
    const url = `${api}/${relationTo}/${id}?depth=0&draft=true&select[${titleField}]=true`
    fetch(url, { credentials: "include", signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Record<string, unknown>>) : null))
      .then((doc) => {
        const title = doc?.[titleField]
        fill(typeof title === "string" ? title : undefined)
      })
      .catch(() => {
        // Aborted by a newer pick, or offline: the editor can still type a label.
      })
    return () => controller.abort()
  }, [key, relationTo, id, titleField, api])

  return <TextField {...props} />
}
