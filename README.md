# Fructa

**A local-first control plane for teams of AI agents.**

[Website](https://fructa.vercel.app) &middot; [Quickstart](#quickstart) &middot; [Contributing](CONTRIBUTING.md) &middot; [Security](SECURITY.md)

Fructa runs a crew of agents against real tasks, with an org structure, live run state, chat, approvals, budgets, routines, and local-model support. It is built for a single operator first: connect a local gateway or an installed harness, create a crew, and give them work.

![Fructa dashboard showing agents, task progress, and recent activity](docs/images/screenshots/dashboard.webp)

| Structure | Tasks |
| --- | --- |
| ![Fructa Structure showing the agent reporting hierarchy](docs/images/screenshots/structure.webp) | ![A task in light mode with a plan and comments from agents](docs/images/screenshots/task-light.webp) |

![Chat with Maya, the chief of staff, alongside the list of agents](docs/images/screenshots/chat.webp)

## What makes Fructa different

- **Fructa Structure** — a live view of the crew hierarchy from real reporting lines: roles, status, current work, search, keyboard navigation, and manager changes.
- **Produce crew, not mascots** — twelve illustrated agents with idle, working, thinking, waiting, asleep, and done states. The same crew appears in onboarding, the roster, chat, profiles, and mentions.
- **Local-first models** — connect a local OpenAI-compatible gateway, OpenCode, or any installed harness without needing a cloud account.
- **Real operator surfaces** — chat, tasks, inbox, profiles, plugins, dashboards, and approvals share one data model and live updates.
- **Fast by default** — route-level code splitting, lazy editors and diagrams, and English-only first paint with other locales loaded on demand.

## Quickstart

Requires **Node.js 24.11+** and **pnpm 9.15+**.

> **Rust is optional.** Native agent runs need **Rust 1.94.1+** (with `rustfmt`).
> Without Rust, or with an older Rust whose native build fails, the app still
> starts and every other feature works; `pnpm dev` prints a warning and skips
> the native runner.

Install from a git checkout. There is no `npx fructa` package on npm; clone the repository instead.

```bash
git clone https://github.com/VinoSiix/fructa.git
cd fructa
pnpm install
pnpm dev
```

The app runs at `http://localhost:3100`. An embedded PostgreSQL database is created on first run —
no database setup, no configuration, no cloud account. Loopback dev mode needs nothing else; if you
expose the app beyond localhost (Docker, `--bind`, a reverse proxy), copy `.env.example` and set
`BETTER_AUTH_SECRET` first — authenticated mode requires it.

From an existing checkout you can skip the manual steps entirely with one command.
It works without a terminal too: on a first run it creates the default local config
(trusted loopback, embedded database) instead of asking questions.

```bash
pnpm fructa run
```

### Optional native build prerequisites

- **Native Runner (Rust 1.94.1+):** Native agent runs need the `fructa-runnerd` binary. Without a Rust toolchain the app still starts and every other feature works; install Rust 1.94.1+ via [rustup.rs](https://rustup.rs) (with `rustfmt`) or point `FRUCTA_RUNNER_BINARY` at a prebuilt `fructa-runnerd` to enable native runs.
- **Node.js C headers (full workspace builds on Linux):** Running a full `pnpm build` compiles the `SO_PEERCRED` native addon in `@fructa/tailscale-https-broker`, which requires Node.js C headers (`node_api.h`, e.g. from your Node distribution or `~/.cache/node-gyp/<version>/include/node`).

### Docker (no local Node install)

```bash
docker build -t fructa-local .
docker run --name fructa -p 3100:3100 \
  -e HOST=0.0.0.0 \
  -e FRUCTA_HOME=/fructa \
  -e BETTER_AUTH_SECRET="$(openssl rand -hex 32)" \
  -v "$(pwd)/data/docker-fructa:/fructa" \
  fructa-local
```

More install options, first-run onboarding notes, and API-key wiring live in
`doc/DEVELOPING.md` and `doc/DOCKER.md`.

## Repository layout

```text
ui/       React + Vite web app
server/   Express API, orchestration, runners, and persistence
packages/ Shared schemas, DB, adapters, plugins, and runner packages (@fructa/*)
cli/      Fructa command-line entrypoint
```

## Architecture

- **UI** — React 19 + Vite. Routes are split by page; heavy editors (Markdown/Lexical/CodeMirror) and diagrams load on demand. Only English is shipped in the initial bundle; other locales are fetched on first use.
- **Server** — Express, Drizzle ORM, embedded or external PostgreSQL, background workers for runs, routines, budgets, and connectors.
- **Shared** — typed schemas, API contracts, adapters, and plugin SDK live under `packages/` and resolve as `@fructa/*` workspace packages.
- **State** — TanStack Query handles server state; live updates reconcile queries over a single WebSocket.

## Development

```bash
pnpm --filter @fructa/ui typecheck
pnpm --filter @fructa/ui build
pnpm --filter @fructa/server typecheck
pnpm test
```

`pnpm test` automatically links workspace packages and builds `@fructa/shared` and `@fructa/plugin-sdk` on a fresh clone before running Vitest.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request. For security issues, see [SECURITY.md](SECURITY.md).

## Credit

Fructa started from the MIT-licensed [Paperclip](https://github.com/paperclipai/paperclip) codebase. The original MIT licence and copyright are preserved in [LICENSE](LICENSE). Fork ownership and upstream sync notes live in [FORK.md](FORK.md).

## License

MIT
