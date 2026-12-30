# Contributing

Thanks for wanting to help with The Pragmatic Papers. Volunteers build this site, and changes of
every size are welcome, from a typo fix to a new feature.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Where to start

- **You found a bug or have an idea.**
  [Open an issue](https://github.com/digitalgroundgame/pragmatic-papers/issues/new/choose) and pick
  the form that fits.
- **You have a question.** Ask in
  [Discussions](https://github.com/digitalgroundgame/pragmatic-papers/discussions).
- **You found a security problem.** Please don't open an issue. Report it privately, as
  [SECURITY.md](SECURITY.md) describes.
- **You want something to work on.** Issues labelled
  [`good first issue`](https://github.com/digitalgroundgame/pragmatic-papers/labels/good%20first%20issue)
  or [`help wanted`](https://github.com/digitalgroundgame/pragmatic-papers/labels/help%20wanted)
  are open to anyone. Comment on one before you start, so two people don't build the same thing.

## Run the site locally

You need Docker, Node.js 24.22.3 or newer, and pnpm.

```bash
cp .env.example .env
pnpm install && pnpm dev
```

The site runs at http://localhost:8000 and the admin at http://localhost:8000/admin. A new
database is empty, so seed it with example content from the admin dashboard, or with
`pnpm dev:db-seed` while `pnpm dev` is stopped. The
[README](README.md#seeding-the-database) walks through both.

The display font comes from a private package, and you don't need it. Without a `GH_FONT_READ`
token, `pnpm install` puts Inter Bold in its place.

## Make a change

1. **Branch from `dev`** and open your pull request into `dev`. `main` is production, and changes
   reach it through a weekly release.
2. **Keep each pull request to one change.** If you spot an unrelated fix along the way, give it
   its own pull request.
3. **Ship tests with your code.** Every code change comes with tests for what it touches. The
   table in [AGENTS.md](AGENTS.md#test-coverage) says which kind fits.
4. **Create a migration if you changed the database schema.** Run
   `pnpm migrate:create "what_changed"` and commit the result.
5. **Run `pnpm check` before you push.** It runs the checks a pull request has to pass and lists
   what failed. If you touched a block or component, run `pnpm test:storybook` too.

[AGENTS.md](AGENTS.md) is the full guide to the codebase: its commands, its conventions and how
the parts fit together.

## Open a pull request

**Write the title as a [conventional commit](https://www.conventionalcommits.org/)**, such as
`fix(footer): keep the social links on one row` or `feat: article reading time`. Your pull request
is squashed into one commit under that title, and each release takes its version number from
those titles: `feat` makes a minor release, `!` a major one, and anything else a patch. A check
fails a title that doesn't fit.

**Fill in the template.** It asks why the change exists and how you tested it, and for
screenshots of anything a reader sees.

**Expect two reviews.** A maintainer and Claude both review pull requests into `dev`, and the
maintainer's sign-off is what lets yours merge. On a pull request from a fork, Claude's review
doesn't start on its own, so a maintainer starts it. A new push needs a fresh sign-off, so batch
your fixes into one push.

**Previews depend on where your branch lives.** A pull request from a branch in this repository
gets its own preview site. One from a fork doesn't.

## License

The code is licensed under the [MIT license](LICENSE). By opening a pull request, you agree to
license your contribution the same way. The Pragmatic Papers name, logos and brand images, the
articles, and the private display font are not part of that license.
