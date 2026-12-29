"use client"

import React from "react"

import { CARD_ROLE_FIELD, cardRoleLabel } from "@/collections/Users/cardRole"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { SettingsRow } from "./SettingsRow"
import { useSaveSetting } from "./useSaveSetting"

/** Picks which of someone's roles their card shows. Nothing for anyone with one role or none. */
export const CardRolePicker: React.FC<{
  account: AccountSummary
  url: string
  onChange: (account: AccountSummary) => void
}> = ({ account, url, onChange }) => {
  const { error, saving, save } = useSaveSetting(account, url, onChange)
  const roles = account.choices[CARD_ROLE_FIELD] ?? []
  if (roles.length < 2) return null
  const picked = account.settings[CARD_ROLE_FIELD] ?? roles[0]

  return (
    <SettingsRow
      title="Role on your card"
      description="You have more than one. Pick which to show."
    >
      <fieldset aria-label="Role on your card" disabled={saving} className="flex flex-wrap gap-2">
        {roles.map((role) => (
          <label key={role} className="cursor-pointer text-sm">
            <input
              type="radio"
              name="card-role"
              value={role}
              checked={role === picked}
              className="peer sr-only"
              onChange={() =>
                void save(CARD_ROLE_FIELD, role, "Your role didn't save. Try again.", {
                  role: cardRoleLabel(role),
                })
              }
            />
            <span className="text-muted-foreground peer-checked:text-foreground peer-checked:border-foreground peer-focus-visible:ring-ring block rounded-sm border px-3 py-2 peer-checked:font-medium peer-focus-visible:ring-3">
              {cardRoleLabel(role)}
            </span>
          </label>
        ))}
      </fieldset>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </SettingsRow>
  )
}
