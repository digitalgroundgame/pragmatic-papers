"use client"

import { TextField, useConfig, useField, useFormFields } from "@payloadcms/ui"
import type { TextFieldClientComponent } from "payload"
import React, { useEffect, useEffectEvent, useRef } from "react"

/** The path of a field beside `path` in the same group (`menu.0.link.label` → `menu.0.link.reference`). */
export function siblingPath(path: string, name: string): string {
  const dot = path.lastIndexOf(".")
  return dot === -1 ? name : `${path.slice(0, dot)}.${name}`
}

/** A stable key for the chosen document, or `null` when none is chosen. */
export function referenceKey(reference: unknown): string | null {
  if (!reference || typeof reference !== "object") return null
  const { relationTo, value } = reference as {
    relationTo?: string
    value?: number | string | { id: number | string } | null
  }
  const id = typeof value === "object" && value !== null ? value.id : value
  if (!relationTo || id === undefined || id === null || id === "") return null
  return `${relationTo}:${id}`
}

/** The collection and id of a key from `referenceKey`. */
export function splitKey(key: string): { relationTo: string; id: string } {
  const colon = key.indexOf(":")
  return { relationTo: key.slice(0, colon), id: key.slice(colon + 1) }
}

/**
 * A link's Label: picking a document to link to fills it with the document's title, replacing
 * whatever it held, so a menu item names what it points at. A label typed after the pick is
 * kept until the next pick. Custom URLs have no title to read, so they leave it alone.
 */
export const LinkLabelField: TextFieldClientComponent = (props) => {
  const { path } = props
  const { value: label, setValue } = useField<string>({ path })
  const type = useFormFields(([fields]) => fields[siblingPath(path, "type")]?.value)
  const reference = useFormFields(([fields]) => fields[siblingPath(path, "reference")]?.value)
  const { config, getEntityConfig } = useConfig()

  const key = type === "reference" ? referenceKey(reference) : null
  // The last document seen, starting with the one the form opened with: only a different pick
  // fills the label, so opening a saved link, or switching to Custom URL and back, never does.
  const lastKey = useRef(key)

  const currentLabel = useEffectEvent(() => label)
  const titleFieldOf = useEffectEvent(
    (collectionSlug: string): string | undefined =>
      getEntityConfig({ collectionSlug })?.admin?.useAsTitle,
  )
  // An edit made while the title loads wins over it.
  const fill = useEffectEvent((title: string | undefined, labelAtPick: string | undefined) => {
    if (!title || label !== labelAtPick || label === title) return
    setValue(title)
  })
  const api = `${config.serverURL}${config.routes.api}`

  useEffect(() => {
    if (!key || key === lastKey.current) return
    lastKey.current = key
    const { relationTo, id } = splitKey(key)
    const titleField = titleFieldOf(relationTo)
    if (!titleField) return
    const labelAtPick = currentLabel()

    const controller = new AbortController()
    const url = `${api}/${relationTo}/${id}?depth=0&draft=true&select[${titleField}]=true`
    fetch(url, { credentials: "include", signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Record<string, unknown>>) : null))
      .then((doc) => {
        const title = doc?.[titleField]
        fill(typeof title === "string" ? title : undefined, labelAtPick)
      })
      .catch(() => {
        // Aborted by a newer pick, or offline: the editor can still type a label.
      })
    return () => controller.abort()
  }, [key, api])

  return <TextField {...props} />
}
