/**
 * Sends the browser where a sign-in or link endpoint says to go: the endpoint answers with
 * `{ url }`, the provider's page. Resolves false, without navigating, when the request fails
 * or the answer has no URL.
 */
export async function goToRedirect(input: string, init: RequestInit): Promise<boolean> {
  const response = await fetch(input, { method: "POST", ...init }).catch(() => null)
  if (!response?.ok) return false
  const { url } = (await response.json().catch(() => ({}))) as { url?: string }
  if (!url) return false
  window.location.assign(url)
  return true
}
