# Security policy

## Report a vulnerability

Please report security problems privately:
[**report a vulnerability**](https://github.com/digitalgroundgame/pragmatic-papers/security/advisories/new).
Only the maintainers can see what you send. Never report one in a public issue, discussion or
pull request.

Tell us:

- what you found
- where it is (a URL or a file)
- how to reproduce it
- what an attacker could do with it

A proof of concept helps. While you build one, please don't access other people's data, change
content you don't own, or degrade the site.

## What to expect

- We aim to acknowledge your report within **3 days**.
- We aim to tell you within **10 days** whether we can reproduce it and what we plan to do.
- We post updates in the advisory while we work on a fix.
- We publish the advisory once the fix is live on pragmaticpapers.com, and we credit you in it
  unless you would rather stay anonymous.

This is a volunteer project, so there is no bug bounty.

## What's in scope

- The site at [pragmaticpapers.com](https://pragmaticpapers.com), including the admin (`/admin`)
  and the API (`/api`)
- The code in this repository, including its GitHub Actions workflows

## What's out of scope

- Staging and pull request preview sites, unless the same problem affects production
- Findings that need a compromised device or physical access
- Missing security headers or rate limits with no demonstrated impact
- Denial of service and volume testing
- Problems in third-party services we use (Cloudflare, GitHub, Sentry, Payload), unless our
  configuration of one is the problem

## Supported versions

Only the version running on pragmaticpapers.com, which is built from the `main` branch, gets
security fixes.
