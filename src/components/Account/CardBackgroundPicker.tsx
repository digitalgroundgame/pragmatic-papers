"use client"

import React from "react"

import {
  CARD_BACKGROUND_FIELD,
  type CardBackground,
  isCardBackground,
} from "@/collections/Users/cardBackground"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"
import { CardMark, CardPaper } from "./CardPaper"
import { SettingsRow } from "./SettingsRow"
import { useSaveSetting } from "./useSaveSetting"

/** Picks the card's background. The card above changes at once, and back if it didn't save. */
export const CardBackgroundPicker: React.FC<{
  account: AccountSummary
  url: string
  onChange: (account: AccountSummary) => void
}> = ({ account, url, onChange }) => {
  const { error, saving, save } = useSaveSetting(account, url, onChange)
  const saved = account.settings[CARD_BACKGROUND_FIELD]
  const picked = isCardBackground(saved) ? saved : "plain"

  const pick = (background: CardBackground) =>
    save(CARD_BACKGROUND_FIELD, background, "Your background didn't save. Try again.")

  return (
    <SettingsRow title="Card background" description="The paper your card is printed on.">
      <fieldset aria-label="Card background" disabled={saving} className="grid grid-cols-3 gap-3">
        {(account.choices[CARD_BACKGROUND_FIELD] ?? [])
          .filter(isCardBackground)
          .map((background) => (
            <label key={background} className="group/paper cursor-pointer space-y-1.5 text-sm">
              <input
                type="radio"
                name="card-background"
                value={background}
                checked={background === picked}
                className="peer sr-only"
                onChange={() => void pick(background)}
              />
              <span className="border-t-brand bg-card peer-checked:ring-foreground peer-focus-visible:ring-ring ring-offset-background relative block aspect-3/2 overflow-hidden rounded-sm border border-t-4 ring-offset-2 peer-checked:ring-2 peer-focus-visible:ring-3">
                <CardPaper background={background} />
                <CardMark background={background} className="top-1/4 right-3 h-1/2 w-auto" />
              </span>
              <span className="text-muted-foreground peer-checked:text-foreground block peer-checked:font-medium">
                {CARD_BACKGROUND_LOOKS[background].label}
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
