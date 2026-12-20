# Accessibility

We want everyone to be able to read The Pragmatic Papers, whatever device, browser or assistive
technology they use.

## Our goal

We aim for the site to meet the [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)
at level AA. That covers the public site first: articles, volumes, topics, contributor pages and
interactive maps. The admin is built on Payload CMS's own interface, and we fix problems we
find in the parts we've built on top of it.

## How we check

- **Every component and block** has a Storybook story, and every story runs as a test in CI with
  an [axe](https://github.com/dequelabs/axe-core) accessibility check. A violation fails the
  build. Stories don't turn the check off; when a rule has to be skipped, the story names that
  rule and links the issue tracking the fix.
- **Pages** get Lighthouse's accessibility audit on pull requests in review.
- **Colors** in the design system are chosen to pass AA contrast in light and dark mode; axe
  checks them in every story.
- **Images** uploaded through the admin need alt text before they can be saved.
- **Reviews** look at keyboard use, focus order and labels.

Automated checks find only some problems, so reports from people using the site matter most.

## Report a barrier

If something on the site is hard or impossible to use,
[open a bug report](https://github.com/digitalgroundgame/pragmatic-papers/issues/new?template=bug.yml)
and tell us the page, what you were trying to do, and the browser or assistive technology you
use.
