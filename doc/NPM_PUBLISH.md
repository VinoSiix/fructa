# npm publish runbook — making `npx fructa` real

Status (2026-12-30): **nothing is published.** `npm view fructa` and every
`@fructa/*` package 404 — all names are available. The release machinery
(`scripts/release.sh`, `scripts/release-lib.sh`,
`scripts/bootstrap-npm-package.mjs`) exists but has never run against the
registry. Publishing is an outward action: it needs the owner's npm account
and OTP. Do not run any step below without an explicit go.

## What one-command install requires

`cli/package.json` (bin `fructa`/`pc`, version 0.3.1) depends on the workspace
closure below. `pnpm publish` rewrites `workspace:*` deps to real versions, so
every one of them must exist on npm at a matching version **before** `fructa`
can install cleanly:

- `@fructa/shared`, `@fructa/db`, `@fructa/adapter-utils`
- adapters: `claude-local`, `codex-local`, `cursor-cloud`, `cursor-local`,
  `gemini-local`, `grok-local`, `kimi-local`, `opencode-local`, `pi-local`,
  `openclaw-gateway`
- `@fructa/server`, `@fructa/hermes-fructa-adapter`
- `fructa` (the CLI itself)

## Steps

1. **npm org**: scoped names (`@fructa/*`) need an npm org named `fructa`
   (npmjs.com → Create Organization), with the publish user added. The bare
   `fructa` name needs no org.
2. **Login**: `npm login` (OTP). `scripts/release.sh` checks publish auth up
   front (`require_npm_publish_auth`).
3. **See the plan**: `./scripts/release.sh canary --dry-run` (or `stable`)
   from a clean checkout on the release branch. It resolves the package list,
   versions, and dist-tag before touching the registry.
4. **Reserve names (optional)**: `node scripts/bootstrap-npm-package.mjs
   <pkg> --publish` publishes a 0.0.0 placeholder so CI release gates pass and
   trusted publishing can be configured. Note: the script only accepts
   `@fructa/*` names — it cannot reserve the bare `fructa` name.
5. **Publish**: `./scripts/release.sh stable`. Reads calver versions
   (`YYYY.MDD.P`), publishes with `--access public`, waits for registry
   visibility, tags, and writes release notes.
6. **Verify from a clean machine** (this is the actual done-test):
   ```bash
   npx fructa@latest onboard --yes
   ```
   in a fresh directory: embedded Postgres starts, UI answers on
   `http://localhost:3100`, no missing-dependency errors. Native agent runs
   additionally need the `fructa-runnerd` binary (onboard works without it).
7. **Restore the marketing claim**: put `npx fructa onboard --yes` back as the
   cli/README quickstart once step 6 passes. `docs/cli/*`, `docs/adapters/*`,
   `docs/deploy/*`, and `cli/src/commands/channels.ts` already reference
   `npx fructa` — they become true at this point.

## Gotchas

- Trusted publishing (npmjs.com package settings → GitHub Actions OIDC) is the
  nicer long-term path; the current flow is OTP-based local publish. A repo
  publish workflow would live in `.github/workflows/` — the maintainer's token
  currently lacks the `workflow` scope, so workflow changes need a different
  credential.
- `cli/package.dev.json` is a gitignored publish artifact; don't commit it.
- If a publish hits a Sigstore transparency-log error, `release-lib.sh`
  already retries with provenance enabled.
- After the first stable publish, `latest` moves off any 0.0.0 placeholders.
