---
title: Quickstart
summary: Get Fructa running in minutes
---

Get Fructa running locally in under 5 minutes.

## Quick Start (Recommended)

Clone the repository and run from source:

```sh
git clone https://github.com/VinoSiix/fructa.git
cd fructa
pnpm install
pnpm fructa onboard --yes
```

This walks you through setup, configures your environment, and gets Fructa running.

If you already have a Fructa install, rerunning `onboard` keeps your current config and data paths intact. Use `fructa configure` if you want to edit settings.

To start Fructa again later:

```sh
pnpm fructa run
```

> **Note:** The npm package is not published yet. Command examples in these docs use `pnpm fructa` from a repository clone; `npx fructa` becomes an alternative once the package ships.

## Local Development

For contributors working on Fructa itself. Prerequisites: Node.js 24.11+ and pnpm 9+.

Clone the repository, then:

```sh
pnpm install
pnpm dev
```

This starts the API server and UI at [http://localhost:3100](http://localhost:3100).

No external database required — Fructa uses an embedded PostgreSQL instance by default.

A single command can also start everything:

```sh
pnpm fructa run
```

This auto-onboards if config is missing, runs health checks with auto-repair, and starts the server.

## What's Next

Once Fructa is running:

1. Create your first company in the web UI
2. Define a company goal
3. Create a CEO agent and configure its adapter
4. Build out the org chart with more agents
5. Set budgets and assign initial tasks
6. Hit go — agents start their heartbeats and the company runs

<Card title="Core Concepts" href="/start/core-concepts">
  Learn the key concepts behind Fructa
</Card>
