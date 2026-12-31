---
title: Local Development
summary: Set up Fructa for local development
---

Run Fructa locally with zero external dependencies.

## Prerequisites

- Node.js 24.11+
- pnpm 9+

## Start Dev Server

```sh
pnpm install
pnpm dev
```

This starts:

- **API server** at `http://localhost:3100`
- **UI** served by the API server in dev middleware mode (same origin)

No Docker or external database required. Fructa uses embedded PostgreSQL automatically.

## One-Command Bootstrap

For a first-time install:

```sh
pnpm fructa run
```

This does:

1. Auto-onboards if config is missing
2. Runs `fructa doctor` with repair enabled
3. Starts the server when checks pass

## Bind Presets In Dev

Default `pnpm dev` stays in `local_trusted` with loopback-only binding.

To open Fructa to a private network with login enabled:

```sh
pnpm dev --bind lan
```

For Tailscale-only binding on a detected tailnet address:

```sh
pnpm dev --bind tailnet
```

Legacy aliases still work and map to the older broad private-network behavior:

```sh
pnpm dev --tailscale-auth
pnpm dev --authenticated-private
```

Allow additional private hostnames:

```sh
pnpm fructa allowed-hostname dotta-macbook-pro
```

For full setup and troubleshooting, see [Tailscale Private Access](/deploy/tailscale-private-access).

## Health Checks

```sh
curl http://localhost:3100/api/health
# -> {"status":"ok"}

curl http://localhost:3100/api/companies
# -> []
```

## Safe Worktree Bootstrap for Local Agent Runs

For safer parallel local experiments, initialize a dedicated worktree instance instead of reusing your main checkout:

```sh
pnpm fructa worktree:make local-lab --seed-mode minimal
cd ~/fructa-local-lab
pnpm fructa worktree env                       # inspect generated env exports
eval "$(pnpm fructa worktree env)"             # bash/zsh
pnpm fructa run
pnpm fructa doctor
```

If the experiment gets noisy, repair or reseed the worktree without touching the main branch:

```sh
# worktree repair rebuilds the local checkout metadata, so run the checked-out CLI through the direct-exec form.
node cli/node_modules/tsx/dist/cli.mjs cli/src/index.ts worktree repair --branch fructa-local-lab
pnpm fructa worktree reseed --from . --to fructa-local-lab
```

When done, shut it down and remove the isolated state explicitly:

```sh
pnpm fructa worktree:cleanup local-lab --force
```

## Reset Dev Data

To wipe local data and start fresh:

```sh
rm -rf ~/.fructa/instances/default/db
pnpm dev
```

## Data Locations

| Data | Path |
|------|------|
| Config | `~/.fructa/instances/default/config.json` |
| Database | `~/.fructa/instances/default/db` |
| Storage | `~/.fructa/instances/default/data/storage` |
| Secrets key | `~/.fructa/instances/default/secrets/master.key` |
| Logs | `~/.fructa/instances/default/logs` |

Override with environment variables:

```sh
FRUCTA_HOME=/custom/path FRUCTA_INSTANCE_ID=dev pnpm fructa run
```
