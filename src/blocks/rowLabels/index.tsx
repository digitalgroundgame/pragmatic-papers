"use client"

import { Pill } from "@payloadcms/ui/elements/Pill"
import { useField, useForm, useRowLabel } from "@payloadcms/ui"
import React from "react"

import { RowLabelText } from "@/fields/rowLabel/RowLabel"
import { useDocTitle } from "@/fields/rowLabel/useDocTitle"

import { docInBlock, summarizeBlock, summarizeColumn } from "./summaries"
import "./index.css"

/** Payload's own base class for the blocks field, so the row looks native. */
const baseClass = "blocks-field"

const number = (rowNumber: number | undefined): string =>
  String((rowNumber ?? 0) + 1).padStart(2, "0")

/**
 * Payload's block header, with what the block holds as its name box's placeholder. Payload's own
 * `SectionTitle` always says "Untitled" there, so its markup is repeated here.
 */
export function BlockRowLabel({ name }: { name: string }): React.ReactNode {
  const { data, path, rowNumber } = useRowLabel()
  const { disabled } = useForm()
  const namePath = `${path}.blockName`
  const { setValue, value } = useField<string>({ path: namePath })
  const title = useDocTitle(docInBlock(data))
  const placeholder = summarizeBlock(data) || (title ?? " ") || "Add a name"
  return (
    <>
      <span className={`${baseClass}__block-number`}>{number(rowNumber)}</span>
      <Pill className={`${baseClass}__block-pill`} pillStyle="white" size="small">
        {name}
      </Pill>
      <div
        className="section-title block-row-label__name"
        data-empty={!value}
        data-value={value || placeholder}
      >
        <input
          aria-label="Block name"
          className="section-title__input"
          id={namePath}
          name={namePath}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          readOnly={disabled}
          type="text"
          value={value || ""}
        />
      </div>
    </>
  )
}

export function ColumnRowLabel(): React.ReactNode {
  const { data, rowNumber } = useRowLabel()
  return (
    <RowLabelText name={`Column ${(rowNumber ?? 0) + 1}`}>{summarizeColumn(data)}</RowLabelText>
  )
}
