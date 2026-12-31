"use client"

import React from "react"

import { CARD_ROLE_FIELD, cardRoleLabel } from "@/collections/Users/cardRole"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"
import { cn } from "@/utilities/utils"

import { DASHED, HIT } from "./CardHitBoxes"
import { SettingsRow } from "./SettingsRow"
import { useSaveSetting } from "./useSaveSetting"

interface CardRoleProps {
  account: AccountSummary
  url: string
  onChange: (account: AccountSummary) => void
}

function useCardRole({ account, url, onChange }: CardRoleProps) {
  const { error, saving, save } = useSaveSetting(account, url, onChange)
  const roles = account.choices[CARD_ROLE_FIELD] ?? []
  return {
    error,
    saving,
    roles,
    picked: account.settings[CARD_ROLE_FIELD] ?? roles[0],
    pick: (role: string) =>
      void save(CARD_ROLE_FIELD, role, "Your role didn't save. Try again.", {
        role: cardRoleLabel(role),
      }),
  }
}

/**
 * The same choice on the card itself, over the role. It's a setting and not part of the design, so
 * it's saved as soon as it's picked.
 */
export const CardRoleBox: React.FC<CardRoleProps> = (props) => {
  const { error, saving, roles, picked, pick } = useCardRole(props)
  if (roles.length < 2) return null
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Change the role"
          title="Change the role"
          disabled={saving}
          className={cn(HIT, "-inset-x-2 -inset-y-2 z-13", DASHED)}
        />
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuRadioGroup value={picked} onValueChange={(role) => pick(String(role))}>
            {roles.map((role) => (
              <DropdownMenuRadioItem key={role} value={role} closeOnClick className="min-h-11">
                {cardRoleLabel(role)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {error ? (
        <span
          role="alert"
          className="bg-popover text-destructive absolute top-full right-0 z-20 mt-4 rounded-sm border px-2 py-1 font-sans text-sm font-normal tracking-normal normal-case"
        >
          {error}
        </span>
      ) : null}
    </>
  )
}

/** Picks which of someone's roles their card shows. Nothing for anyone with one role or none. */
export const CardRolePicker: React.FC<CardRoleProps> = (props) => {
  const { error, saving, roles, picked, pick } = useCardRole(props)
  if (roles.length < 2) return null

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
              onChange={() => pick(role)}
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
