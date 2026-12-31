---
title: Setup Commands
summary: Onboard, run, doctor, and configure
---

Instance setup and diagnostics commands.

## `fructa run`

One-command bootstrap and start:

```sh
pnpm fructa run
```

Does:

1. Auto-onboards if config is missing
2. Runs `fructa doctor` with repair enabled
3. Starts the server when checks pass

Choose a specific instance:

```sh
pnpm fructa run --instance dev
```

## `fructa onboard`

Interactive first-time setup:

```sh
pnpm fructa onboard
```

If Fructa is already configured, rerunning `onboard` keeps the existing config in place. Use `fructa configure` to change settings on an existing install.

First prompt:

1. `Quickstart` (recommended): local defaults (embedded database, no LLM provider, local disk storage, default secrets)
2. `Advanced setup`: full interactive configuration

Start immediately after onboarding:

```sh
pnpm fructa onboard --run
```

Quickstart defaults + immediate start:

```sh
pnpm fructa onboard --yes
```

When onboarding starts Fructa from an interactive terminal, it opens the
onboarding page in your browser once. Non-interactive terminals stay silent.
Suppress browser opening explicitly for headless or automated runs with either
environment variable:

```sh
FRUCTA_NO_BROWSER=1 pnpm fructa onboard --yes
FRUCTA_OPEN_ON_LISTEN=false pnpm fructa onboard --yes
```

On an existing install, `--yes` now preserves the current config and just starts Fructa with that setup.

## `fructa doctor`

Health checks with optional auto-repair:

```sh
pnpm fructa doctor
pnpm fructa doctor --repair
```

Validates:

- Server configuration
- Database connectivity
- Secrets adapter configuration, including AWS Secrets Manager non-secret env
  config when selected
- Storage configuration
- Missing key files

## `fructa configure`

Update configuration sections:

```sh
pnpm fructa configure --section server
pnpm fructa configure --section secrets
pnpm fructa configure --section storage
```

`--section secrets` updates the deployment-level provider used as the fallback
for secrets that do not target a specific company vault. Per-company provider
vaults (named instances, default vault selection, multiple vaults per provider,
coming-soon GCP/Vault) live in the web app under
`Company Settings → Secrets → Provider vaults` and the
`/api/companies/{companyId}/secret-provider-configs` API.

## `fructa env`

Show resolved environment configuration:

```sh
pnpm fructa env
```

This now includes bind-oriented deployment settings such as `FRUCTA_BIND` and `FRUCTA_BIND_HOST` when configured.

## `fructa allowed-hostname`

Allow a private hostname for authenticated/private mode:

```sh
pnpm fructa allowed-hostname my-tailscale-host
```

## Local Storage Paths

| Data | Default Path |
|------|-------------|
| Config | `~/.fructa/instances/default/config.json` |
| Database | `~/.fructa/instances/default/db` |
| Logs | `~/.fructa/instances/default/logs` |
| Storage | `~/.fructa/instances/default/data/storage` |
| Secrets key | `~/.fructa/instances/default/secrets/master.key` |

Override with:

```sh
FRUCTA_HOME=/custom/home FRUCTA_INSTANCE_ID=dev pnpm fructa run
```

Or pass `--data-dir` directly on any command:

```sh
pnpm fructa run --data-dir ./tmp/fructa-dev
pnpm fructa doctor --data-dir ./tmp/fructa-dev
```
