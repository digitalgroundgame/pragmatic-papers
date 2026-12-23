# Accessibility

Everyone should be able to read The Pragmatic Papers, whatever device, browser or assistive
technology they use.

## Report a barrier

If something on the site is hard or impossible to use, please
[open a bug report](https://github.com/digitalgroundgame/pragmatic-papers/issues/new?template=bug.yml).
Tell us the page, what you were trying to do, and the browser or assistive technology you use.

Automated checks catch only some problems, so your report is the best way for us to find the
rest.

## Our goal

We aim to meet the
[Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/) at level AA.

The public site comes first: articles, volumes, topics, contributor pages and interactive maps.
The admin uses Payload's interface, and there we fix problems in the parts we build on top of it.

## How we check

- **Components.** Every component and block has a Storybook story, and CI runs each story with an
  [axe](https://github.com/dequelabs/axe-core) accessibility check. A violation fails the build.
  A story that has to skip a rule names the rule and links the issue tracking its fix.
- **Pages.** Pull requests in review get Lighthouse's accessibility audit.
- **Colors.** The design system's colors are chosen to pass AA contrast in light and dark mode,
  and axe checks them.
- **Images.** An image uploaded in the admin needs alt text before it can be saved.
- **Reviews.** Reviewers look at keyboard use, focus order and labels.
