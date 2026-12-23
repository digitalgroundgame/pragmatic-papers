# Tests

## Test databases

`pnpm test:integration`, `pnpm test:e2e` and `node scripts/check-pending-migrations.mjs`
get their database from `startTestDatabase()` in `scripts/test-db.mjs`. They never read
`DATABASE_URI` (that's your dev database in `.env`); they only set it for the Payload
processes they start.

- By default it `docker run`s `postgres:17-alpine` on a random localhost port and removes
  it on exit, Ctrl-C or SIGTERM. A container left by a `kill -9` is swept by the next run.
- It pulls Docker Hub's official image through Amazon's mirror,
  `public.ecr.aws/docker/library/`, as `docker-compose.yml` and both Dockerfiles do:
  Docker Hub rate-limits anonymous pulls. CI pulls its copy in GHCR instead
  (`ghcr.io/digitalgroundgame/postgres:17-alpine`, set by `TEST_DB_IMAGE` and used by
  every Postgres service), logged in with the job's `GITHUB_TOKEN`, because GitHub's
  shared runners share their IPs and ran out of ECR Public's anonymous pulls too.
  `.github/workflows/ci-images.yml` refreshes that copy weekly, along with a GHCR copy of
  the Node image the CI Dockerfile builds on (`ghcr.io/digitalgroundgame/node`), which
  `build-app-image` pulls logged in, falling back to `mirror.gcr.io` (then ECR Public)
  until the copy exists.
- Integration and E2E start from a **pre-migrated snapshot image**
  (`pragmatic-papers-test-db:<hash>`, keyed on `src/migrations/**` and the Postgres image),
  so they skip `payload migrate` until a migration changes; a miss migrates once and commits
  a new one. The pending-migrations check always replays from scratch, and CI (`CI` set)
  never uses a snapshot. `docker image rm` the tags to force a fresh migrate.
- `TEST_DATABASE_URI` points them at an existing database instead (CI's E2E jobs, whose
  containers can't start their own). It is refused if it names the same database as
  `DATABASE_URI` in `.env`.

## Uploads in S3

Production keeps uploads in S3, where the browser sends most of them itself; local dev, CI,
previews and staging keep them on disk. `tests/integration/s3Uploads.test.ts` runs the S3 path:
`startBucket()` (`tests/integration/helpers/bucket.ts`) starts an in-memory bucket inside the
test process and turns S3 on, so it needs no Docker image and no credentials. Add a case there
when a hook on Media or Maps reads the uploaded file, or writes to another collection.

- The Payload config reads the storage settings as it loads, so such a test calls
  `startBucket()` first and imports `testUsers` afterwards, with `await import()`.
- `saveFromBrowser` picks a file's route as the admin does: straight to the bucket, except SVGs,
  which Payload only accepts through the server.
- The bucket doesn't check signatures, permissions or CORS, so a wrong production credential or
  bucket policy still shows up only there.

`scripts/check-pending-migrations.mjs` checks the schema twice, with uploads on disk and in S3,
because the S3 plugin adds columns only when it's on.
