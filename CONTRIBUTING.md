# Contributing

Thanks for helping with The Pragmatic Papers. This page covers how to get set up and what a pull
request needs. [AGENTS.md](AGENTS.md) is the detailed guide to the codebase, for people and coding
agents alike; this page points into it rather than repeating it.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Where to start

- **Found a bug or have an idea?** [Open an issue](https://github.com/digitalgroundgame/pragmatic-papers/issues/new/choose)
  with the Bug, Feature or Task form.
- **Have a question?** Ask in [Discussions](https://github.com/digitalgroundgame/pragmatic-papers/discussions).
- **Found a security problem?** Don't open an issue: follow [SECURITY.md](SECURITY.md).
- **Want something to work on?** Issues labelled
  [`good first issue`](https://github.com/digitalgroundgame/pragmatic-papers/labels/good%20first%20issue)
  or [`help wanted`](https://github.com/digitalgroundgame/pragmatic-papers/labels/help%20wanted)
  are open to anyone. Comment on one before starting, so two people don't build the same thing.

## Setting up

You need Docker, Node.js 24.22.3 or newer, and pnpm. The [README](README.md#quick-start) has the
steps; in short:

```bash
cp .env.example .env
pnpm install && pnpm dev
```

The site runs at http://localhost:8000 and the admin at http://localhost:8000/admin. Seed the
database from the admin's dashboard or with `pnpm dev:db-seed` (see the README).

The display font comes from a private package. You don't need it: without the `GH_FONT_READ`
token the site falls back to system fonts.

## Making a change

1. **Branch from `dev`**, and open your pull request into `dev`. `main` is production, and changes
   reach it through the weekly release.
2. **Keep it to one change.** An unrelated fix you spot along the way gets its own pull request.
3. **Add tests with the change.** Every code change ships with tests that cover what it touches: a
   unit test for a utility, a Storybook story for a block or component, an integration test for a
   hook or API route. The table in [AGENTS.md](AGENTS.md#test-coverage) says which fits.
4. **Run `pnpm check`** before you push. It runs formatting, lint, types, migrations, unit tests and
   a build, and lists what failed. If you touched a block or component, also run
   `pnpm test:storybook`.
5. **Changed the database schema?** Run `pnpm migrate:create "what_changed"` and commit the
   migration.

## Pull requests

- **Title it as a [conventional commit](https://www.conventionalcommits.org/)**, like
  `fix(footer): keep the social links on one row` or `feat: article reading time`. The merge queue
  squashes your pull request under its title, and the release train reads those titles to pick
  the next version (`feat` is a minor release, `!` a major one, anything else a patch). A check
  fails titles that don't fit.
- **Fill in the template**: why the change exists, screenshots for anything a reader sees, and how
  you tested it.
- **Review.** A maintainer and Claude both review pull requests into `dev`. A maintainer's approval
  is what lets it merge, and pushing a new commit asks for a fresh one, so batch your fixes.
- **Preview.** Pull requests from branches in this repository get their own preview site.
  Pull requests from forks don't, so a maintainer may check yours out to try it.

## License

The code is licensed under the [AGPL-3.0](LICENSE). By opening a pull request you agree that your
contribution is licensed the same way. The site's name, branding and articles aren't part of
that license; [NOTICE.md](NOTICE.md) has the details.
