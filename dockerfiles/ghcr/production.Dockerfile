# The production app's Dockerfile while it runs images built in GitHub Actions
# (.github/workflows/deploy-image.yml, switched on by the Production environment's COOLIFY_APP_UUID).
#
# The workflow builds PragmaticPapers.ci.Dockerfile on a GitHub runner, pushes it to GHCR as
# :<branch>-<commit> and :main, then asks Coolify to deploy this app. Coolify's "build" of
# this file only pulls :main (it builds Dockerfile apps with --pull), so it needs no build
# server and none of the app's build variables. Point the app back at
# PragmaticPapers.Dockerfile to have Coolify build the site itself again
# (dockerfiles/README.md, "Staging and production built in GitHub Actions").
FROM ghcr.io/digitalgroundgame/pragmatic-papers-production:main

# Coolify reads a Dockerfile app's health check from this file, not from the image.
# Same as the image's: the start period covers Payload migrating as it starts.
HEALTHCHECK --interval=30s --timeout=5s --start-period=300s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-3000}/api/users/me" || exit 1
