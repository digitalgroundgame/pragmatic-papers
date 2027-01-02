"use client"

import { useDocumentInfo, useFormFields } from "@payloadcms/ui"
import type { SerializedEditorState } from "@payloadcms/richtext-lexical/lexical"
import React from "react"

import { findFootnotes } from "@/collections/Articles/hooks/generateFootnotes"

import { numberFootnotes } from "./numbering"
import { getFootnotes } from "./utils"

/** The list as it will be saved, read from the editor so it doesn't wait for a save. */
export const FootnotesPreview: React.FC = () => {
  const { data } = useDocumentInfo()

  const content = useFormFields(
    ([fields]) => fields.content?.value as SerializedEditorState | null | undefined,
  )
  const footnotes = content
    ? numberFootnotes(findFootnotes(content).map((fields) => ({ ...fields })))
    : getFootnotes(data)

  if (!footnotes.length) return null

  return (
    <div className="field-type">
      <div className="label-wrapper">
        <p className="field-label">Footnotes</p>
      </div>
      <ol
        style={{
          margin: 0,
          paddingLeft: "1.5rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.5rem",
        }}
      >
        {footnotes.map((footnote, i) => (
          <li key={footnote.id ?? i}>
            {footnote.note}
            {footnote.attributionEnabled && footnote.link?.url && (
              <>
                {" — "}
                <a
                  href={footnote.link.url}
                  target={footnote.link.newTab ? "_blank" : undefined}
                  rel={footnote.link.newTab ? "noopener noreferrer" : undefined}
                  style={{ textDecoration: "underline" }}
                >
                  {footnote.link.url}
                </a>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
