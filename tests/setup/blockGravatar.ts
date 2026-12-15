/** Answers every request to gravatar.com with a 404, so no test reaches it. */
export function blockGravatar(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    if (new URL(url).hostname.endsWith("gravatar.com")) {
      return Promise.resolve(new Response(null, { status: 404 }))
    }
    return fetchImpl(input, init)
  }
}
