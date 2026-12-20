# Security policy

## Reporting a vulnerability

Please don't report security problems in public issues, discussions or pull requests.

Report them privately through GitHub instead:
[**Report a vulnerability**](https://github.com/digitalgroundgame/pragmatic-papers/security/advisories/new)
(Security tab → Advisories → Report a vulnerability). Only the maintainers can see the report.

Include what you found, where (a URL or file), how to reproduce it, and what an attacker could
do with it. A proof of concept helps, but please don't access other people's data, change content
you don't own, or degrade the site to make one.

## What happens next

- We aim to acknowledge a report within **3 days** and to tell you within **10 days** whether we
  can reproduce it and what we plan to do.
- We'll keep you updated in the advisory while we fix it, and credit you in the published
  advisory unless you'd rather stay anonymous.
- We publish the advisory once the fix is live on pragmaticpapers.com.

This is a volunteer project, so there's no bug bounty.

## Scope

In scope:

- The site at [pragmaticpapers.com](https://pragmaticpapers.com), including the admin (`/admin`)
  and the API (`/api`)
- The code in this repository, including its GitHub Actions workflows

Out of scope:

- Staging and pull request preview sites, unless the same problem affects production
- Findings that need a compromised device or browser, or physical access
- Missing security headers or rate limits with no demonstrated impact
- Denial of service and volume testing
- Problems in third-party services we use (Cloudflare, GitHub, Sentry, Payload CMS); report those
  to the vendor. If our configuration of one is the problem, that's in scope.

## Supported versions

Only the version running on pragmaticpapers.com, built from the `main` branch, gets security fixes.
