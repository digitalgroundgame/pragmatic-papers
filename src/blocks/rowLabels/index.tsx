"use client"

import { Pill, SectionTitle, useDocumentInfo, useRowLabel } from "@payloadcms/ui"
import React from "react"

import { summarizeBlock, summarizeColumn } from "./summaries"
import "./index.css"

/** Payload's own base class for the blocks field, so the row looks native. */
const baseClass = "blocks-field"

const number = (rowNumber: number | undefined): string =>
  String((rowNumber ?? 0) + 1).padStart(2, "0")

/** Payload's block header, name box included, plus a line on what the block holds. */
export function BlockRowLabel({ name }: { name: string }): React.ReactNode {
  const { data, path, rowNumber } = useRowLabel<{ blockName?: string }>()
  const { hasSavePermission } = useDocumentInfo()
  const summary = summarizeBlock(data)
  return (
    <>
      <span className={`${baseClass}__block-number`}>{number(rowNumber)}</span>
      <Pill className={`${baseClass}__block-pill`} pillStyle="white" size="small">
        {name}
      </Pill>
      <span className="block-row-label__name" data-empty={!data?.blockName}>
        <SectionTitle path={`${path}.blockName`} readOnly={!hasSavePermission} />
      </span>
      {summary ? <span className="block-row-label__summary">{summary}</span> : null}
    </>
  )
}

export function ColumnRowLabel(): React.ReactNode {
  const { data, rowNumber } = useRowLabel()
  return (
    <span className="block-row-label__column">
      Column {(rowNumber ?? 0) + 1}{" "}
      <span className="block-row-label__summary">{summarizeColumn(data)}</span>
    </span>
  )
}
