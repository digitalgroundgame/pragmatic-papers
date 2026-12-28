import type { AccountSummary } from "@/plugins/sso/endpoints/account"

/** Changes the account; returns it as saved, or the message to show. */
export async function saveAccount(
  url: string,
  changes: Record<string, string>,
  notSaved: string,
): Promise<AccountSummary | string> {
  const response = await fetch(url, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  }).catch(() => null)
  const result = (await response?.json().catch(() => null)) as
    (Partial<AccountSummary> & { message?: string }) | null | undefined
  if (!response || !result) return notSaved
  if (!response.ok) return result.message ?? notSaved
  return result as AccountSummary
}
