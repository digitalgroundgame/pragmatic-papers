import { useState } from "react"

import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { saveAccount } from "./saveAccount"

/** Saves a setting that shows on the card at once, and puts the card back if it didn't save. */
export function useSaveSetting(
  account: AccountSummary,
  url: string,
  onChange: (account: AccountSummary) => void,
) {
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async (
    field: string,
    value: string,
    notSaved: string,
    shown: Partial<AccountSummary> = {},
  ) => {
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
