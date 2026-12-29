import { useState } from "react"

import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { saveAccount } from "./saveAccount"

interface SaveSetting {
  error: string | null
  saving: boolean
  save: (
    field: string,
    value: string,
    notSaved: string,
    shown?: Partial<AccountSummary>,
  ) => Promise<void>
}

/** Saves a setting that shows on the card at once, and puts the card back if it didn't save. */
export function useSaveSetting(
  account: AccountSummary,
  url: string,
  onChange: (account: AccountSummary) => void,
): SaveSetting {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save: SaveSetting["save"] = async (field, value, notSaved, shown = {}) => {
    setSaving(true)
    setError(null)
    onChange({ ...account, ...shown, settings: { ...account.settings, [field]: value } })
    const outcome = await saveAccount(url, { [field]: value }, notSaved)
    if (typeof outcome === "string") {
      setError(outcome)
      onChange(account)
    } else {
      onChange(outcome)
    }
    setSaving(false)
  }

  return { error, saving, save }
}
