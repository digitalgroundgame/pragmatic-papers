"use client"

import { useRowLabel } from "@payloadcms/ui"
import React from "react"

import { readRow, type RowPart } from "./readRow"
import "./index.css"

/** A row's name, then what's in it, dimmer and cut to one line. */
export function RowLabelText({
  name,
  children,
}: {
  name: string
  children?: React.ReactNode
}): React.ReactNode {
  return (
    <span className="fields-row-label">
      {name} <span className="fields-row-label__summary">{children}</span>
    </span>
  )
}

export function FieldsRowLabel({
  name,
  parts,
}: {
  name: string
  parts: RowPart[]
}): React.ReactNode {
  const { data, rowNumber } = useRowLabel()
  return (
    <RowLabelText name={`${name} ${(rowNumber ?? 0) + 1}`}>
      {readRow(data, parts).join(": ")}
    </RowLabelText>
  )
}
