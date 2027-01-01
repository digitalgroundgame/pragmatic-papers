---
name: verify
description: Run the site and the admin from this checkout and check a change by using it - seed a database, start the dev server, sign in as a seeded user, screenshot the changed page. Use after changing anything a reader or staff member sees, or when asked to verify, run, or screenshot the app. Works in a cloud session with no Docker and no outside network.
---

# Verify a change in the running app

Tests say the code does what the test expects. This is for seeing the change
work: open the page it touches, use it, and show the result.

## 1. Start

In a **cloud session** (no Docker; Postgres is already installed):

```bash
pnpm install --frozen-lockfile        # only when node_modules is missing
pg_isready || pg_ctlcluster 16 main start
# once: .env is gitignored, and the seed and next dev both read it, in every later command
[ -f .env ] || printf '%s\n' DATABASE_URI=postgres://postgres:postgres@127.0.0.1:5432/pp_dev \
  PAYLOAD_SECRET=dev-secret USE_LOCAL_STORAGE=true SERVER_URL=http://localhost:8000 > .env
psql postgres://postgres:postgres@127.0.0.1:5432/postgres -c 'create database pp_dev'   # once
NODE_ENV=development pnpm exec tsx scripts/seed-dev.ts                                  # ~35 s
mkdir -p /tmp/verify && (pnpm dev:next > /tmp/verify/dev.log 2>&1 &)
curl -s -o /dev/null -w '%{http_code}\n' --retry 30 --retry-connrefused --retry-delay 2 --max-time 180 http://localhost:8000/
```

`pp_dev` is not the database tests use (`pp_test`, `TEST_DATABASE_URI`): keep
them apart, since the seed deletes all content.

On **someone's own machine** (Docker), use a throwaway database and a port of your own.
`pnpm dev:db-seed` would delete everything in their dev database (port 9000), and port 8000
is their server. Work in a git worktree, since uploads and `.next` belong to the checkout:

```bash
pnpm install --frozen-lockfile        # only when node_modules is missing
pnpm exec playwright install chromium # for shoot.ts; does nothing when it's there
mkdir -p /tmp/verify
printf '%s\n' DATABASE_URI=postgres://postgres:postgres@127.0.0.1:9001/pp_verify \
  PAYLOAD_SECRET=dev-secret USE_LOCAL_STORAGE=true SERVER_URL=http://localhost:8001 \
  VERIFY_URL=http://localhost:8001 > /tmp/verify/env
docker run -d --rm --name pp-verify -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=pp_verify \
  -p 127.0.0.1:9001:5432 public.ecr.aws/docker/library/postgres:17-alpine
until docker exec pp-verify pg_isready -h 127.0.0.1 -U postgres; do sleep 1; done
set -a; . /tmp/verify/env; set +a     # again in every new shell, shoot.ts's included: it wins over .env
NODE_ENV=development pnpm exec tsx scripts/seed-dev.ts
(pnpm exec next dev -p 8001 --turbopack > /tmp/verify/dev.log 2>&1 &)
curl -s -o /dev/null -w '%{http_code}\n' --retry 30 --retry-connrefused --retry-delay 2 --max-time 180 http://localhost:8001/
```

If 9001 or 8001 is taken, pick another port everywhere it appears.

- The seed downloads a few pictures and one audio clip. Where the network
  blocks them it seeds a grey placeholder or silence instead and says so; that
  is fine unless the change is about those files.
- Seeding again is safe and starts from clean content. Seed before starting
  the server, or stop the server first: both push the schema.
- The `curl` retries until the server listens, then waits for the first compile.
  The first request to any route compiles it (10 to 20 seconds). `/tmp/verify/dev.log`
  has the server's output; read it when a page answers 500.

## 2. Look at the change

```bash
node .claude/skills/verify/shoot.ts /articles/<slug>
node .claude/skills/verify/shoot.ts /admin/collections/articles --as editor
node .claude/skills/verify/shoot.ts / --phone --dark --full --out /tmp/verify/home-phone.png
```

`shoot.ts` prints the status, the final URL, the title and console errors, and
saves a PNG under `/tmp/verify/`. A 404, or a redirect to `/admin/login`, means
the role can't see the page. In a cloud session one `ERR_TUNNEL_CONNECTION_FAILED`
console error is the admin's blocked CDN request, not the change. Read the PNG to look at it. `--as` signs in as a
seeded user. Staff use the password `password123`. A member has no password, so
`--as member` signs in as admin and asks `/next/member-session` (local dev only)
for the member's session, the one a provider sign-in would make:

| `--as`        | Role         |
| ------------- | ------------ |
| `admin`       | admin        |
| `chiefeditor` | chief editor |
| `editor`      | editor       |
| `writer1`     | writer       |
| `writer2`     | writer       |
| `narrator`    | narrator     |
| `member`      | member       |

Seeded content: `SEEDED_PAGES` in `src/endpoints/seed/configurations.ts` lists
every seeded page worth opening, each with its path, what it shows, the help docs
it illustrates, the login to view it as (`as`, a `SeedLogin`, the same names as
`--as`) and the experiments it needs. Pick the entry whose `docs` or `shows`
matches your change. The seed turns on every experiment and plugin switch. To see
the site with every beta switch off, seed with `SEED_PRESET=stable`; for a new
site's state (starter pages as drafts, help docs, achievements, the accounts above,
switches at their defaults), `SEED_PRESET=fresh`. `SEEDED_PAGES` describes the
default `full` seed.

For anything a screenshot can't show (typing, clicking, a form), write a short
Playwright script beside your scratch files that imports `chromium` from
`@playwright/test`, and in a cloud session launches it with
`executablePath: "/opt/pw-browsers/chromium"`, as `shoot.ts` does.

## 3. What to check, for each change

1. **Use the part that changed**, as the person it's for: the page a reader
   opens, or the admin screen signed in as the lowest role meant to use it.
2. **Try one thing that should fail**: the role that shouldn't see it, the
   empty or overlong input, the experiment switched off. A check that can't
   fail proves nothing.
3. **Look at it** at desktop and phone width, and in dark mode when colors
   changed.
4. **Report what you saw**, not what you expect: the command, the status line
   it printed and the screenshot. If something couldn't be checked here (a
   blocked host, S3, email, the Worker), say so and why.

## 4. Stop

In a cloud session:

```bash
pkill -f 'next dev -p 8000'
```

On someone's own machine, stop only what you started. The database goes with its container:

```bash
pkill -f 'next dev -p 8001'
docker stop pp-verify
```
