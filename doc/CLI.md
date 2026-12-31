# CLI Reference

Fructa CLI now supports both:

- installation and lifecycle management (`install`, `uninstall`, `update`, `upgrade`, `service`)
- instance setup/diagnostics (`onboard`, `doctor`, `configure`, `env`, `allowed-hostname`, `env-lab`)
- control-plane client operations (issues, approvals, agents, activity, dashboard)

## Browser-approved Board authentication

`npx fructa auth login --api-base <instance-url>` creates a ten-minute
challenge and prints a browser approval link. The link uses the instance's
canonical public origin when configured, so reverse proxies do not send the
browser to an internal upstream hostname. Sign in to the instance, review
the requesting command and full Board access, then approve. The pending token
cannot authenticate before approval. The CLI verifies its resulting identity
before storing its credential in its private auth store. The default Board key
expires after thirty days; `npx fructa auth logout` attempts server-side revocation and removes the
local credential; check its `revoked` result.

A requested company supplies audit context, not a restriction on the key's
access. Approval requires current access to that company (active membership or
instance-admin authority). A different person cannot take over an approved
challenge. Cancellation and approval serialize on the same challenge; cancelling
an already approved challenge does not revoke its key.

The instance limits challenge creation to twenty requests per minute per client
IP, and polling to 120, using separate process-local budgets. The normal
one-second poll interval remains supported. HTTP 429 includes `Retry-After`.
Operators behind a proxy must configure `TRUST_PROXY` for their actual trusted
proxy boundary; client-supplied forwarding headers alone never mint a budget.
These limits are per instance process, not a distributed denial-of-service or
historical-record retention guarantee.

The browser approval page retries only rate-limited challenge reads, up to
three times. It honors the server delay, or waits sixty seconds when no valid
delay is provided. Scheduling stops at ten minutes or a known earlier
challenge expiry. Browser suspension can delay a queued read. The server still
enforces the original expiry. Approval is never resubmitted automatically.

Cloud front doors must preserve only anonymous challenge creation and
capability-bound status polling. Approval uses the normal signed-in browser;
no Cloud user identity is synthesized for the CLI's unauthenticated requests.

## Security: safe invocation for content-bearing arguments

Use `npx fructa` for any command whose argument can hold untrusted or
semi-trusted content. Untrusted content includes issue text, comment bodies,
Markdown, pasted snippets, and model output. `npx` runs the CLI binary directly.
It passes the argument as an inert `argv` value. It does not run a shell over the
value. `npx fructa` works on any machine with Node: it runs a local install
of the `fructa` package, and it fetches the published package when no local
install is present.

Do not use `pnpm fructa` for a content-bearing argument. `pnpm fructa`
is a `package.json` script. `pnpm` builds a `/bin/sh` command string and appends
the argument to it, so the shell reads the argument first. The shell interprets
these spans before the CLI starts:

- command substitution: a backtick pair or `$( )`
- variable expansion: `$NAME` or `${NAME}` (this can leak a secret value into the persisted argument)

A crafted value can run an arbitrary command as the invoking user. A crafted
value can also expand an environment variable into the stored argument. No
CLI-side check stops this, because the shell runs before `cli/src` starts. This
is true even when the argument comes from a quoted shell variable, because `pnpm`
re-evaluates the value in its own shell.

Safe forms:

- `npx fructa <command> <args>` — the documented default. It passes an inert
  `argv` value and runs on any machine.
- `node cli/node_modules/tsx/dist/cli.mjs cli/src/index.ts <command> <args>` —
  the safe form to run the local source from a monorepo checkout. It is the exact
  command that the `pnpm fructa` script wraps, but it runs directly, so no
  shell reads the argument. Use it when you must test your local `cli/src`
  changes with a content-bearing argument.

Unsafe or broken forms:

- `pnpm fructa <command> <args>` — unsafe. `pnpm` runs the argument through a
  shell first.
- `pnpm run <script> -- <args>`, or any `package.json` script that wraps the CLI —
  unsafe for the same reason.
- `pnpm exec fructa <command> <args>` — broken. The root workspace does not
  depend on the `fructa` package, so `pnpm` does not link its binary into
  `node_modules/.bin`. The command fails with `Command "fructa" not found`,
  even after a build. Do not use it.

Static placeholders only: a document must show a static placeholder such as
`<host>` in a command example, never a live `$( )` or `$NAME` span. The reader's
own shell expands such a span on paste, before any CLI or `npx` receives argv, so
a direct-exec form does not stop it.

`pnpm fructa` stays acceptable only for a fully literal local lifecycle or
setup command. A fully literal command carries no substitutable value. It has no
placeholder, no example value the reader replaces, no interpolation, no path, no
ref, no id, and no name. It holds the subcommand and, at most, flags that take no
value.

The allowlist of literal commands lives in one place:
`server/src/__tests__/cli-invocation-safety.test.ts`. A guard test enforces it
fail-closed. Any `pnpm fructa` line whose command string is not an exact
allowlist entry is an offender. The allowlist holds commands such as `run`,
`onboard`, `onboard --yes`, `doctor`, `configure --section <name>`, `connect`,
`env-lab up`, `env-lab down`, `context show`, `context list`,
`worktree ensure-seeded`, and `worktree env`.

Every invocation that carries a positional value or an option value uses
`npx fructa` instead. This covers a hostname (`allowed-hostname`), an import
URL or folder (`company import`), an identifier or secret (`--company-id`,
`--agent-id`, `--claim-secret`), a payload (`--payload-json`), free text
(`--body`, `--title`, `--comment`), a data directory (`--data-dir`), an instance
(`--instance`), a bind preset (`--bind`), a context-profile name, and every
worktree path, ref, id, or name option. A runtime value counts as non-fixed even
when it looks safe. The private-hostname guard builds `allowed-hostname <value>`
from the request Host header, so it uses `npx fructa`.

For a command that must run the local checked-out source with a value, use the
direct-exec form: `node cli/node_modules/tsx/dist/cli.mjs cli/src/index.ts
<command> <args>`.

The `pnpm --filter @fructa/*` build and test commands are not CLI
invocation. They do not change.

### Offline and air-gapped use

`npx fructa` runs offline when the `fructa` package is already in a
local install or in the npm cache. It reaches the network only when the package
is in neither place.

To force cache-only resolution and block any network attempt, run
`npx --offline fructa <command> <args>`. Use `npx --prefer-offline
fructa` when you accept a fetch only for a missing package.

To prepare an air-gapped host, install the package one time while the host is
online. Run `npm install -g fructa`, or run the documented `install.sh`
path. After that step, both `npx fructa` and the installed `fructa`
binary run offline. Both pass an inert `argv` value.

To move the package without a registry, run `npm pack fructa` on an online
host. Copy the tarball to the air-gapped host. Run `npm install -g
./fructa-<version>.tgz`.

Do not use `pnpm fructa` as an offline fallback for a content-bearing
argument. It runs the argument through a shell first, offline or online. It also
resolves only inside a monorepo checkout.

A monorepo contributor who works offline uses the direct-exec form that this
section documents above: `node cli/node_modules/tsx/dist/cli.mjs
cli/src/index.ts <command> <args>`. It passes an inert `argv` value and runs the
local source.

## Base Usage

Use repo script in development:

```sh
pnpm fructa --help
```

Recommended installation and interactive onboarding:

```sh
curl -fsSLO https://fructa.ing/install.sh
curl -fsSLO https://fructa.ing/install.sh.sha256
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum -c install.sh.sha256
else
  shasum -a 256 -c install.sh.sha256
fi
bash install.sh
```

The checksum detects transfer or publishing mistakes but is served from the
same origin as the installer. Use a release-tag or commit-pinned GitHub copy
when you need an independently hosted source. Piped installs require supported
Node.js, npm, and npx to already be installed; download the script first before
allowing it to bootstrap Node.js with privileged package-manager commands.

First-time local bootstrap from a source checkout:

```sh
pnpm fructa run
```

Choose local instance:

```sh
npx fructa run --instance dev
```

## Isolated Manual Test Drives

`fructa test-drive` creates or reuses an isolated local data directory,
ensures one usable CEO agent exists in a fresh database, starts Fructa in the
foreground, and opens the browser after initialization succeeds. It never
installs a background service and never creates a goal, project, issue, task,
or heartbeat.

```sh
npx fructa test-drive \
  [-d, --data-dir <path>] \
  [--company-name <name>] \
  [--agent-name <name>] \
  [--harness <claude|codex|opencode>] \
  [--model <model-id>] \
  [--api-key-env <variable> | --api-key <value>] \
  [--no-browser]
```

Defaults are `Test Company`, a `CEO` agent with the `ceo` role, and the Claude
harness. Without `--data-dir`, every invocation creates a unique OS temporary
directory and prints its absolute path. The directory is retained after exit
for inspection. An explicit data directory is reused and is never reset. The
reused directory must use Fructa's embedded database; `DATABASE_URL`,
`DATABASE_MIGRATION_URL`, and configs with `database.mode: postgres` are
rejected so test-drive cannot mutate an external database. The server also
ignores the invocation directory's `.env` for test-drive launches, while still
loading the selected instance's own environment file. Reused directories also
retain the normal guard against colliding with a managed Fructa service. The
server uses the first available loopback port at or above `3100`, so an
unrelated local Fructa process can remain running.

Harness configuration:

| Harness | Agent adapter | Agent credential variable | Model |
| --- | --- | --- | --- |
| `claude` | `claude_local` | `ANTHROPIC_API_KEY` | Optional; omitted uses the adapter default |
| `codex` | `codex_local` | `OPENAI_API_KEY` | Optional; omitted uses the adapter default |
| `opencode` | `opencode_local` | `OPENROUTER_API_KEY` | Required as `<provider>/<model>` |

A harness credential is optional. Without one, Fructa creates the agent without
a stored secret, and the harness uses credentials already on the machine:
Claude/Codex login state or OpenCode's configured providers. This is the
default local-first path:

```sh
npx fructa test-drive --harness claude
npx fructa test-drive --harness opencode --model ollama/qwen2.5-coder:7b
```

OpenCode model references retain their complete path, including additional
slashes, and may name any configured provider:

```sh
OPENROUTER_API_KEY=... npx fructa test-drive \
  --harness opencode \
  --model openrouter/anthropic/claude-sonnet-4.5
```

Credentials are read from `--api-key`, the variable named by `--api-key-env`,
or the harness's canonical environment variable shown in the table. Passing
`--api-key` or `--api-key-env` requires that a credential be present; omitting
both allows local harness auth. `--api-key` and `--api-key-env` are mutually
exclusive. A custom source variable is still stored and projected under the
canonical target variable:

```sh
MY_ROUTER_KEY=... npx fructa test-drive \
  --harness opencode \
  --model openrouter/openai/gpt-5.4 \
  --api-key-env MY_ROUTER_KEY
```

Credentials are stored through Fructa's user-secret reference path and are
redacted from Fructa command output. Fructa does not print `--api-key`,
and it removes the value from its JavaScript argument view immediately after
Commander parses it. Fructa does not put the raw argument list in telemetry,
API metadata, or diagnostics. Command wrappers, operating-system process
listings, and shell history can still expose values passed in arguments. This
is an explicit tradeoff for the local test-drive workflow. Prefer an exported
canonical variable or `--api-key-env` when that matters. Provider connectivity,
local harness installation, credential validity, and model availability are
intentionally checked only when the agent first runs.

When invoked inside a linked Git worktree, the command ignores inherited
`FRUCTA_IN_WORKTREE` state, launches in worktree mode, and verifies **Run
tasks in this worktree** is armed for the current instance before opening the
browser. In a primary checkout or non-Git directory it launches without
worktree mode and does not alter the setting. On reuse, if any company already
exists, all bootstrap flags are ignored and companies, agents, and secrets are
left untouched; worktree-setting reconciliation is the only permitted
mutation.

Use `--no-browser` for a foreground instance that prints its ready URL without
opening it.

## Install, Update, And Uninstall

The managed install and update commands below resolve the `fructa` package
from npm and are unavailable until the npm publish. Until then, run the CLI
from a repository clone with `pnpm fructa <command>`.

Managed installs keep CLI payloads under `~/.fructa/cli`, expose a stable
`~/.local/bin/fructa` shim, switch versions atomically, and retain two
previous payloads for rollback.

```sh
fructa install
fructa install --canary
fructa install --version <version>
fructa install --ref <branch|tag|sha> [--repo owner/repo]
fructa update
fructa update --latest|--beta|--nightly|--canary|--version <version>
fructa update --rollback
fructa upgrade
fructa uninstall
```

`upgrade` aliases `update`. `uninstall` removes managed code and the shim but
preserves instance data under `~/.fructa/instances/`. See
`doc/INSTALLING.md` for installation methods, security notes, PATH setup, and
the complete update and rollback behavior.

## Onboarding And Service Management

Interactive onboarding offers to install a background service on supported
platforms. `--yes` never installs it implicitly; automation must opt in.

```sh
fructa onboard
fructa onboard --yes
fructa onboard --yes --install-service
fructa onboard --yes --no-install-service
```

Service lifecycle commands remain under the `service` namespace:

```sh
fructa service install [--no-start-now] [--no-start-on-login]
fructa service uninstall
fructa service start
fructa service stop
fructa service restart [--wait]
fructa service status [--json]
fructa service logs [-f]
```

Every service verb supports `--instance <id>` and `--json`. Linux and WSL2 use
a systemd user unit when available; macOS uses a LaunchAgent. Unsupported
environments receive foreground `fructa run` guidance.

`fructa doctor` includes managed-install and service-health diagnostics in
addition to configuration, storage, database, logging, and port checks.

## Deployment Modes

Mode taxonomy and design intent are documented in `doc/DEPLOYMENT-MODES.md`.

Current CLI behavior:

- `fructa onboard` and `fructa configure --section server` set deployment mode in config
- server onboarding/configure ask for reachability intent and write `server.bind`
- `fructa run --bind <loopback|lan|tailnet>` passes a quickstart bind preset into first-run onboarding when config is missing
- runtime can override mode with `FRUCTA_DEPLOYMENT_MODE`
- `fructa run` and `fructa doctor` still do not expose a direct low-level `--mode` flag

Canonical behavior is documented in `doc/DEPLOYMENT-MODES.md`.

Allow an authenticated/private hostname (for example custom Tailscale DNS):

```sh
npx fructa allowed-hostname dotta-macbook-pro
```

Bring up the default local SSH fixture for environment testing:

```sh
pnpm fructa env-lab up
pnpm fructa env-lab doctor
pnpm fructa env-lab status --json
pnpm fructa env-lab down
```

All client commands support:

- `--data-dir <path>`
- `--api-base <url>`
- `--api-key <token>`
- `--context <path>`
- `--profile <name>`
- `--json`

Company-scoped commands also support `--company-id <id>`.

API base resolution order:

1. `--api-base <url>`
2. `FRUCTA_API_URL`
3. selected context profile `apiBase`
4. local Fructa config server port
5. `http://localhost:3100`

Connection failures include the attempted URL and a `GET /api/health` check hint.

## Connect Wizard

```sh
pnpm fructa connect
```

`connect` confirms the resolved API base, verifies `GET /api/health`, authenticates board access when needed, and saves a persona-aware profile:

- `persona=board` for board operator profiles
- `persona=agent` with `agentId` and `agentName` for agent profiles

Profiles store token env-var names, not plaintext tokens. The wizard prints shell exports for the newly created token.

Use `--data-dir` on any CLI command to isolate all default local state (config/context/db/logs/storage/secrets) away from `~/.fructa`:

```sh
npx fructa run --data-dir ./tmp/fructa-dev
npx fructa issue list --data-dir ./tmp/fructa-dev
```

## Context Profiles

Store local defaults in `~/.fructa/context.json`:

```sh
npx fructa context set --api-base http://localhost:3100 --company-id <company-id>
npx fructa context set --persona agent --agent-id <agent-id> --api-key-env-var-name FRUCTA_API_KEY
pnpm fructa context show
pnpm fructa context list
npx fructa context use default
```

To avoid storing secrets in context, set `apiKeyEnvVarName` and keep the key in env:

```sh
npx fructa context set --api-key-env-var-name FRUCTA_API_KEY
export FRUCTA_API_KEY=...
```

## Organization Commands

```sh
npx fructa company list
npx fructa company get <company-id>
npx fructa company current [--company-id <company-id>]
npx fructa company stats
npx fructa company create --payload-json '{...}'
npx fructa company update <company-id> --payload-json '{...}'
npx fructa company branding:update <company-id> --payload-json '{...}'
npx fructa company archive <company-id>
npx fructa company export <company-id> --out ./company --include company,agents,projects,issues,skills
npx fructa company export:preview <company-id> --payload-json '{...}'
npx fructa company export:api <company-id> --payload-json '{...}'
npx fructa company import ./company --target new --new-company-name "Imported Company"
npx fructa company import:preview <company-id> --payload-json '{...}'
npx fructa company import:apply <company-id> --payload-json '{...}'
npx fructa company delete <company-id-or-prefix> --yes --confirm <same-id-or-prefix>
```

Examples:

```sh
npx fructa company delete PAP --yes --confirm PAP
npx fructa company delete 5cbe79ee-acb3-4597-896e-7662742593cd --yes --confirm 5cbe79ee-acb3-4597-896e-7662742593cd
```

Notes:

- With agent authentication, `company list` and `company current` are
  agent-safe company selectors. `company list` first tries the board-wide list;
  if that is forbidden, it uses `--company-id`, `FRUCTA_COMPANY_ID`, context,
  or `/api/agents/me` and then reads only that scoped company.
- `company create` requires board/instance-admin authentication because it is
  an instance-wide setup command.
- `company delete` needs the company `owner` role, and `company archive` needs
  `owner` or `admin`. Instance admins and the local board can do both. A board
  API key has its user's role, and agents can do neither.
- `FRUCTA_ENABLE_COMPANY_DELETION=false` makes the server refuse deletion for everyone.

## Issue Commands

```sh
npx fructa issue list --company-id <company-id> [--status todo,in_progress] [--assignee-agent-id <agent-id>] [--match text]
npx fructa issue get <issue-id-or-identifier>
npx fructa issue create --company-id <company-id> --title "..." [--description "..."] [--status todo] [--priority high] [--parent-id <issue-id> | --standalone]
npx fructa issue update <issue-id> [--status in_progress] [--comment "..."]
npx fructa issue delete <issue-id> --yes
npx fructa issue comment <issue-id> --body "..." [--attachment-id <id...>] [--reopen]
npx fructa issue comments <issue-id> [--limit 50]
npx fructa issue comment:get <issue-id> <comment-id>
npx fructa issue comment:delete <issue-id> <comment-id>
npx fructa issue runs <issue-id-or-identifier>
npx fructa issue live-runs <issue-id-or-identifier>
npx fructa issue active-run <issue-id-or-identifier>
npx fructa issue heartbeat-context <issue-id>
npx fructa issue checkout <issue-id> --agent-id <agent-id> [--expected-statuses todo,backlog,blocked]
npx fructa issue release <issue-id>
npx fructa issue force-release <issue-id>
```

`issue create` sent from an agent run bound to an ordinary execution task is parented under that task when `--parent-id` is omitted; pass `--standalone` to create intentionally top-level work (`parentId: null`). The two flags are mutually exclusive.

Issue subresources are exposed as Fructa API wrappers. Commands that map to broad server schemas accept JSON payloads and validate them with shared schemas before sending.

```sh
npx fructa issue child:create <issue-id> --payload-json '{"title":"Child task"}'
npx fructa issue approvals <issue-id>
npx fructa issue approval:link <issue-id> <approval-id>
npx fructa issue approval:unlink <issue-id> <approval-id>
npx fructa issue read <issue-id>
npx fructa issue unread <issue-id>
npx fructa issue archive <issue-id>
npx fructa issue unarchive <issue-id>
npx fructa issue recovery-actions <issue-id>
npx fructa issue recovery:resolve <issue-id> --outcome restored --source-issue-status todo
```

```sh
npx fructa issue documents <issue-id> [--include-system]
npx fructa issue document:get <issue-id> <key>
npx fructa issue document:put <issue-id> <key> --body-file ./plan.md [--title Plan]
npx fructa issue document:lock <issue-id> <key>
npx fructa issue document:unlock <issue-id> <key>
npx fructa issue document:revisions <issue-id> <key>
npx fructa issue document:restore <issue-id> <key> <revision-id>
npx fructa issue document:delete <issue-id> <key>
```

```sh
npx fructa issue work-products <issue-id>
npx fructa issue work-product:create <issue-id> --payload-json '{"type":"pull_request","provider":"github","title":"PR"}'
npx fructa issue work-product:update <work-product-id> --payload-json '{"status":"archived"}'
npx fructa issue work-product:delete <work-product-id>
npx fructa issue interactions <issue-id>
npx fructa issue interaction:create <issue-id> --payload-json '{"kind":"request_confirmation","payload":{"version":1,"prompt":"Continue?"}}'
npx fructa issue interaction:accept <issue-id> <interaction-id> [--selected-client-keys key1,key2]
npx fructa issue interaction:reject <issue-id> <interaction-id> [--reason "..."]
npx fructa issue interaction:respond <issue-id> <interaction-id> --answers-json '[{"questionId":"q1","optionIds":["yes"]}]'
npx fructa issue interaction:cancel <issue-id> <interaction-id> [--reason "..."]
```

```sh
npx fructa issue tree-state <issue-id>
npx fructa issue tree-preview <issue-id> --payload-json '{"mode":"pause"}'
npx fructa issue tree-holds <issue-id> [--status active] [--include-members]
npx fructa issue tree-hold:create <issue-id> --payload-json '{"mode":"pause","reason":"review"}'
npx fructa issue tree-hold:get <issue-id> <hold-id>
npx fructa issue tree-hold:release <issue-id> <hold-id> [--payload-json '{"reason":"done"}']
npx fructa issue attachments <issue-id>
npx fructa issue attachment:upload <issue-id> --company-id <company-id> --file ./artifact.txt
npx fructa issue attachment:download <attachment-id> [--out ./artifact.txt]
npx fructa issue attachment:delete <attachment-id>
npx fructa issue label:list --company-id <company-id>
npx fructa issue label:create --company-id <company-id> --name bug --color '#ff0000'
npx fructa issue label:delete <label-id>
npx fructa issue feedback:votes <issue-id>
npx fructa issue feedback:vote <issue-id> --payload-json '{"targetType":"issue_comment","targetId":"...","vote":"up"}'
```

## Project Commands

```sh
npx fructa project list --company-id <company-id>
npx fructa project get <project-id-or-shortname> [--company-id <company-id>]
npx fructa project create --company-id <company-id> --name "Launch Site" [--goal-ids <id1,id2>] [--lead-agent-id <id>]
npx fructa project update <project-id-or-shortname> [--status in_progress] [--company-id <company-id>]
npx fructa project delete <project-id-or-shortname> --yes [--company-id <company-id>]
```

Advanced project fields accept JSON:

```sh
npx fructa project create --company-id <company-id> --name "Ops" --env-json '{"OPENAI_API_KEY":{"kind":"secret","secretName":"openai-api-key"}}'
npx fructa project update <project-id> --execution-workspace-policy-json '{"enabled":true,"defaultMode":"shared_workspace"}'
```

## Goal Commands

```sh
npx fructa goal list --company-id <company-id>
npx fructa goal get <goal-id>
npx fructa goal create --company-id <company-id> --title "Grow revenue" [--level company] [--status active]
npx fructa goal update <goal-id> [--title "..."] [--status achieved]
npx fructa goal delete <goal-id> --yes
```

## Agent Commands

```sh
npx fructa agent list --company-id <company-id>
npx fructa agent get <agent-id>
npx fructa agent create --company-id <company-id> --payload-json '{"name":"Builder","adapterType":"codex_local"}'
npx fructa agent hire --company-id <company-id> --payload-json '{...}'
npx fructa agent update <agent-id> --payload-json '{"title":"Senior Builder"}'
npx fructa agent delete <agent-id> --yes
npx fructa agent me
npx fructa agent inbox
npx fructa agent inbox-mine --user-id <board-user-id>
npx fructa agent wake <agent-id-or-shortname> [--company-id <company-id>] [--reason "..."] [--payload '{"issueId":"..."}']
npx fructa agent pause <agent-id>
npx fructa agent resume <agent-id>
npx fructa agent clear-error <agent-id>
npx fructa agent approve <agent-id>
npx fructa agent terminate <agent-id>
npx fructa agent heartbeat:invoke <agent-id>
npx fructa agent claude-login <agent-id>
npx fructa agent local-cli <agent-id-or-shortname> --company-id <company-id>
```

`agent clear-error` uses the server's existing clear-error action. The server
checks permissions and the agent state. Use it to clear an error after addressing
its cause; use `agent resume` to resume a paused agent.

Agent configuration and runtime endpoints:

```sh
npx fructa agent permissions:update <agent-id> --payload-json '{"canCreateAgents":true,"canCreateSkills":true,"canAssignTasks":true}'
npx fructa agent permission:grant <agent-id> commentary:view
npx fructa agent permission:revoke <agent-id> commentary:view
npx fructa agent configuration <agent-id>
npx fructa agent config-revisions <agent-id>
npx fructa agent config-revision:get <agent-id> <revision-id>
npx fructa agent config-revision:rollback <agent-id> <revision-id>
npx fructa agent runtime-state <agent-id>
npx fructa agent runtime-state:reset-session <agent-id> [--task-key <key>]
npx fructa agent task-sessions <agent-id>
npx fructa agent skills <agent-id>
npx fructa agent skills:sync <agent-id> --desired-skills fructa,github --mode add
npx fructa agent instructions-path:update <agent-id> --payload-json '{"path":"/path/to/AGENTS.md"}'
npx fructa agent instructions-bundle <agent-id>
npx fructa agent instructions-bundle:update <agent-id> --payload-json '{"mode":"managed"}'
npx fructa agent instructions-file:get <agent-id> --path AGENTS.md
npx fructa agent instructions-file:put <agent-id> --path AGENTS.md --content-file ./AGENTS.md --base-revision-id <revision-id>
npx fructa agent instructions-file:put <agent-id> --path notes.md --content-file ./notes.md --base-hash <content-hash>
npx fructa agent instructions-file:delete <agent-id> --path AGENTS.md --yes
```

`permission:grant` and `permission:revoke` require a Board login with
`users:manage_permissions` in the agent's company. They change one permission
key and preserve all other grants. A grant applies without starting a new run.
Granting a key replaces that key's scope with an unscoped company grant;
revoking removes the key. Use `agent get <agent-id> --json` to inspect
`access.grants`. These commands do not reactivate an inactive membership.

Agent config, instructions, skills, project env, environment, secret, and workspace edits affect the next run. Active runs finish with the config they started with. When a saved session, reused workspace, or sandbox lease no longer matches the effective next-run config, Fructa may start fresh execution and records non-sensitive freshness categories in run result JSON and workspace operation logs.

`agent local-cli` is the quickest way to run local Claude/Codex manually as a Fructa agent:

- creates a new long-lived agent API key
- installs missing Fructa skills into `~/.codex/skills` and `~/.claude/skills`
- prints `export ...` lines for `FRUCTA_API_URL`, `FRUCTA_COMPANY_ID`, `FRUCTA_AGENT_ID`, and `FRUCTA_API_KEY`

Example for shortname-based local setup:

```sh
npx fructa agent local-cli codexcoder --company-id <company-id>
npx fructa agent local-cli claudecoder --company-id <company-id>
```

## Token Commands

Agent API keys are scoped to one company and one agent. Plaintext tokens are printed once at creation.

```sh
npx fructa token agent create --company-id <company-id> --agent <agent-id-or-name> --name external-worker
npx fructa token agent list --company-id <company-id> --agent <agent-id-or-name>
npx fructa token agent revoke --company-id <company-id> --agent <agent-id-or-name> <key-id>
```

Named board API keys use the board authorization model, support revocation and expiration metadata, and are audited server-side.

```sh
npx fructa token board create --company-id <company-id> --name external-admin
npx fructa token board create --name short-lived --ttl-days 7
npx fructa token board list
npx fructa token board revoke <key-id>
```

## Run Commands

`fructa run` without a subcommand still bootstraps and starts a local Fructa instance. The subcommands below inspect and control API heartbeat runs.

```sh
npx fructa run list --company-id <company-id> [--agent-id <agent-id>] [--limit 50]
npx fructa run live --company-id <company-id> [--limit 50] [--min-count 0]
npx fructa run get <run-id>
npx fructa run events <run-id> [--after-seq 0] [--limit 200]
npx fructa run log <run-id> [--offset 0] [--limit-bytes 16384] [--text]
npx fructa run cancel <run-id>
npx fructa run issues <run-id>
npx fructa run workspace-operations <run-id>
npx fructa run workspace-log <operation-id> [--offset 0] [--limit-bytes 16384] [--text]
npx fructa run watchdog-decision <run-id> --decision continue [--reason "..."]
```

## Routine Commands

`fructa routines disable-all` remains the local maintenance command. The singular `routine` group maps to the REST API.

```sh
npx fructa routine list --company-id <company-id> [--project-id <project-id>]
npx fructa routine create --company-id <company-id> --payload-json '{...}'
npx fructa routine get <routine-id>
npx fructa routine update <routine-id> --payload-json '{...}'
npx fructa routine revisions <routine-id>
npx fructa routine revision:restore <routine-id> <revision-id>
npx fructa routine runs <routine-id> [--limit 50]
npx fructa routine run <routine-id> [--payload-json '{...}']
npx fructa routine trigger:create <routine-id> --payload-json '{...}'
npx fructa routine trigger:update <trigger-id> --payload-json '{...}'
npx fructa routine trigger:delete <trigger-id>
npx fructa routine trigger:rotate-secret <trigger-id>
npx fructa routine trigger:fire <public-id> [--payload-json '{...}']
```

## Prompt Handoff

Prompt handoff creates Fructa work. It does not create a chat session.

```sh
npx fructa agent-prompt <agent-name-or-id> <agent-api-key> "Prompt here"
npx fructa agent prompt --agent <agent-name-or-id> --api-key-env FRUCTA_API_KEY "Prompt here"
npx fructa agent prompt --profile my-agent "Prompt here"
npx fructa board prompt --company-id <company-id> --agent <agent-name-or-id> "Prompt here"
```

By default the command creates a `todo` issue assigned to the target agent and wakes the agent. Use `--issue <issue-id>` to add a comment to existing work, and `--no-wake` to skip the wakeup.

## Skills Commands

`fructa skills` covers three distinct operations:

1. **Company install** — adds or updates a row in `company_skills` for the
   whole company. This is what `skills install`, `skills import`, `skills create`,
   and `skills scan-projects` do.
2. **Agent attach** — merges an agent's *desired* company skill set with an
   explicit `add`, `remove`, or `replace` mode (`skills agent sync`/`clear`).
   This is a desired-state operation on the agent's adapter config; it does not
   change the company library.
3. **Adapter runtime sync** — the adapter reconciles the desired skill set
   with files on disk and reports an `AgentSkillSnapshot` (`skills agent list`).
   `skills agent sync` triggers this automatically after updating desired state.

Required Fructa runtime skills (heartbeat, etc.) remain server-enforced and
are added on top of whatever the desired set names.

Company skill mutations (`skills install`, `skills import`, `skills create`, and
`skills scan-projects`) are open to same-company actors by default. Missing
`skills:create` grants and `canCreateSkills` settings do not deny these commands;
only an explicit company skill policy restriction does. Core safety and company
boundary checks still apply, and `agents:create` remains required when a command
also creates agents.

### Catalog (app-shipped skills)

The Fructa app ships a curated catalog under `@fructa/skills-catalog`.
Browse and inspect commands never mutate company state; `install` adds a catalog
skill to the company library.

```sh
npx fructa skills browse [--kind bundled|optional] [--category <slug>] [--query <text>]
npx fructa skills search "<text>" [--kind bundled|optional] [--category <slug>]
npx fructa skills inspect <catalog-id-or-key-or-slug>
npx fructa skills install <catalog-id-or-key-or-slug> [--as <slug>] [--force] --company-id <company-id>
```

Catalog semantics:

- **Bundled** skills live in `packages/skills-catalog/catalog/bundled/<category>/<slug>`
  and are recommended defaults for most companies. They use canonical key
  `fructa/bundled/<category>/<slug>`.
- **Optional** skills live in `packages/skills-catalog/catalog/optional/<category>/<slug>`
  and are role-specific or domain-specific (browser, AWS ops, etc.). Same key
  shape with `optional` in place of `bundled`.
- `skills install` materializes the catalog files into a company-managed skill
  directory and records provenance (`catalogId`, `catalogKey`, `packageVersion`,
  `originHash`, …) so future updates and audit decisions stay consistent.
- `--as <slug>` overrides the company skill slug. `--force` may replace a
  same-key catalog-managed skill but never bypasses hard validation or hard-stop
  audit findings.

Examples:

```sh
npx fructa skills browse --kind bundled --company-id <company-id>
npx fructa skills search "pull request" --kind bundled
npx fructa skills inspect github-pr-workflow
npx fructa skills install github-pr-workflow --company-id <company-id>
npx fructa skills install fructa:optional:browser:agent-browser --company-id <company-id>
```

External GitHub, skills.sh, local-path, and URL sources still go through
`skills import`; catalog commands are for the app-shipped catalog only.

### Organization library

```sh
npx fructa skills list --company-id <company-id>
npx fructa skills show <skill-id-or-key-or-slug> --company-id <company-id>
npx fructa skills file <skill-id-or-key-or-slug> [--path SKILL.md] --company-id <company-id>
npx fructa skills import <source> --company-id <company-id>
npx fructa skills create --name "Review PRs" [--slug review-prs] [--description "..."] [--body-file SKILL.md] --company-id <company-id>
npx fructa skills scan-projects [--project-id <id>...] [--workspace-id <id>...] --company-id <company-id>
npx fructa skills check [skill-id-or-key-or-slug] --company-id <company-id>
npx fructa skills update <skill-id-or-key-or-slug> [--force] --company-id <company-id>
npx fructa skills update --all [--force] --company-id <company-id>
npx fructa skills audit [skill-id-or-key-or-slug] --company-id <company-id>
npx fructa skills reset <skill-id-or-key-or-slug> [--yes] [--force] --company-id <company-id>
npx fructa skills remove <skill-id-or-key-or-slug> --yes --company-id <company-id>
```

`skills import <source>` accepts a skills.sh URL, the equivalent
`<owner>/<repo>/<skill>` shorthand, a GitHub URL, a local path, or an
`npx skills add …` command. See `references/company-skills.md` in the agent
skill bundle for the source-type table.

`skills check`, `skills update`, `skills audit`, and `skills reset` are the
maintenance loop for catalog-installed skills:

- `check` reports whether each skill's installed bytes match its pinned origin
  (`hasUpdate`, `installedHash`, `originHash`, `updateHoldReason`,
  `auditVerdict`).
- `update` installs the pinned update through the existing install-update API.
  `--all` checks every company skill and updates only those with
  `hasUpdate=true`. `--force` discards local-modification or soft-audit holds;
  hard-stop audit findings still block the update.
- `audit` re-scans installed bytes and reports findings without executing
  anything.
- `reset` reinstalls a catalog-managed skill from its pinned origin, discarding
  local edits. Prompts in a TTY; requires `--yes` for non-interactive use.

### Agent attach

```sh
npx fructa skills agent list <agent-id-or-shortname> --company-id <company-id>
npx fructa skills agent sync <agent-id-or-shortname> --skill <skill-id-or-key-or-slug> [--skill <skill-id-or-key-or-slug>...] --mode <add|remove|replace> --company-id <company-id>
npx fructa skills agent clear <agent-id-or-shortname> --yes --company-id <company-id>
```

`skills agent sync` requires a merge mode and returns the resulting adapter
`AgentSkillSnapshot`. `add` preserves all unnamed assignments, `remove` deletes
only named assignments, and `replace` destructively overwrites the complete
non-required desired skill set.
`skills agent clear` sends an empty desired list. Required Fructa skills are
still enforced by the server in both cases.

### Notes

- Skill references accept company skill `id`, canonical `key`, or unique
  `slug`; catalog references accept catalog `id`, `key`, or unique `slug`.
- `skills file` prints raw file content in human mode so it can be piped.
- `skills create --body-file -` reads the skill markdown body from stdin.
- `skills remove`, `skills reset`, and `skills agent clear` prompt in a TTY and
  require `--yes` in non-interactive use.
- `--json` prints the raw API result for each command.

## Teams Commands

`fructa teams` works with the app-shipped team catalog in
`@fructa/teams-catalog`. Browse, search, inspect, and file reads do not
change company state. `preview` runs the company import planner, and `install`
imports the catalog team into an existing company.

```sh
npx fructa teams browse [--kind bundled|optional] [--category <slug>] [--query <text>]
npx fructa teams search "<text>" [--kind bundled|optional] [--category <slug>]
npx fructa teams inspect <catalog-id-or-key-or-slug> [--file TEAM.md]
npx fructa teams preview <catalog-id-or-key-or-slug> --company-id <company-id>
npx fructa teams install <catalog-id-or-key-or-slug> --company-id <company-id>
```

Preview/install options:

- Under agent authentication, use `fructa company list --json`,
  `fructa company current --json`, or `FRUCTA_COMPANY_ID` to select the
  target company. `company list` falls back to the scoped current company when
  board-wide listing is forbidden. `teams install` creates agents and therefore
  requires board authentication, an `agents:create` grant, or an agent with the
  `canCreateAgents` permission (enabled by default for newly created
  standard-trust agents; low-trust agents and pre-existing agents without an
  explicit value stay disabled).
- `--request-approval-on-forbidden` turns a 403 install denial into a linked
  board approval request instead of a raw failed command; use
  `--approval-issue-id <id>` to attach it to a specific issue. During Fructa
  task runs with `FRUCTA_TASK_ID` set, this fallback is automatic so
  agent-run walkthroughs leave a pending approval path instead of a raw 403.
- `--target-manager-agent-id <id>` or `--target-manager-slug <slug>` reparents
  catalog root agents under an existing manager.
- `--agent <slug>` and `--selected-file <path>` narrow the import.
- `--collision-strategy rename|skip|replace` controls name/key collisions.
- `--allow-external-sources`, `--allow-unpinned-optional-sources`, and
  `--allow-local-path-sources` explicitly opt into higher-trust source policy.
  Local-path sources are development-only and stay blocked unless that flag is
  passed.

## Secrets Commands

```sh
npx fructa secrets list --company-id <company-id>
npx fructa secrets declarations --company-id <company-id> [--include agents,projects] [--kind secret]
npx fructa secrets create --company-id <company-id> --name anthropic-api-key --value-env ANTHROPIC_API_KEY
npx fructa secrets link --company-id <company-id> --name prod-stripe-key --provider aws_secrets_manager --external-ref <provider-ref>
npx fructa secrets doctor --company-id <company-id>
npx fructa secrets provider-configs --company-id <company-id>
npx fructa secrets provider-config:create --company-id <company-id> --payload-json '{...}'
npx fructa secrets provider-config:discovery-preview --company-id <company-id> --payload-json '{...}'
npx fructa secrets provider-config:get <config-id>
npx fructa secrets provider-config:update <config-id> --payload-json '{...}'
npx fructa secrets provider-config:default <config-id>
npx fructa secrets provider-config:health <config-id>
npx fructa secrets provider-config:delete <config-id>
npx fructa secrets remote-import:preview --company-id <company-id> --payload-json '{...}'
npx fructa secrets remote-import --company-id <company-id> --payload-json '{...}'
npx fructa secrets migrate-inline-env --company-id <company-id> [--apply]
```

Secret listing and declarations never print secret values. `create` accepts
`--value-env` so shell history does not capture the value. `link` records
provider-owned references without copying the secret value into Fructa.
For AWS-backed secrets, `secrets doctor` reports missing non-secret provider
env and the expected AWS SDK runtime credential source; do not store AWS
bootstrap credentials in Fructa secrets.

Per-company provider vaults (multiple vault instances per provider, default
vault selection, coming-soon GCP/Vault) can be configured from the board UI under
`Organization Settings → Secrets → Vaults` or through the provider-config CLI
commands above. See the
[secrets deploy guide](../docs/deploy/secrets.md#provider-vaults) and
[API reference](../docs/api/secrets.md#provider-vaults) for the contract.

## Approval Commands

```sh
npx fructa approval list --company-id <company-id> [--status pending]
npx fructa approval get <approval-id>
npx fructa approval create --company-id <company-id> --type hire_agent --payload '{"name":"..."}' [--issue-ids <id1,id2>]
npx fructa approval approve <approval-id> [--decision-note "..."]
npx fructa approval reject <approval-id> [--decision-note "..."]
npx fructa approval request-revision <approval-id> [--decision-note "..."]
npx fructa approval resubmit <approval-id> [--payload '{"...":"..."}']
npx fructa approval comment <approval-id> --body "..."
```

## Activity Commands

```sh
npx fructa activity list --company-id <company-id> [--agent-id <agent-id>] [--entity-type issue] [--entity-id <id>]
npx fructa activity create --company-id <company-id> --payload-json '{...}'
npx fructa activity issue <issue-id>
```

## Dashboard Commands

```sh
npx fructa dashboard get --company-id <company-id>
```

## Org And Agent Config Commands

```sh
npx fructa whoami
npx fructa openapi
npx fructa org get --company-id <company-id>
npx fructa org svg --company-id <company-id> [--out org.svg]
npx fructa org png --company-id <company-id> [--out org.png]
npx fructa agent-config list --company-id <company-id>
```

## Access, Profile, And Instance Commands

```sh
npx fructa profile session
npx fructa profile get
npx fructa profile update --payload-json '{...}'
npx fructa profile company-user <user-slug> --company-id <company-id>
npx fructa invite list --company-id <company-id>
npx fructa invite create --company-id <company-id> --payload-json '{...}'
npx fructa invite revoke <invite-id>
npx fructa invite show <token>
npx fructa invite accept <token> [--payload-json '{...}']
npx fructa invite onboarding:text <token>
npx fructa join list --company-id <company-id> [--status pending_approval]
npx fructa join approve <request-id> --company-id <company-id>
npx fructa join reject <request-id> --company-id <company-id>
npx fructa join claim-key <request-id> --claim-secret <secret>
npx fructa member list --company-id <company-id>
npx fructa member update <member-id> --company-id <company-id> --payload-json '{...}'
npx fructa member role-and-grants <member-id> --company-id <company-id> --payload-json '{...}'
npx fructa member permissions <member-id> --company-id <company-id> --payload-json '{...}'
npx fructa member archive <member-id> --company-id <company-id> [--payload-json '{...}']
npx fructa admin user list [--query <text>]
npx fructa admin user promote <user-id>
npx fructa admin user demote <user-id>
npx fructa admin user company-access <user-id>
npx fructa admin user company-access:update <user-id> --payload-json '{...}'
```

CLI auth challenge endpoints are also exposed for tooling that needs the raw challenge lifecycle:

```sh
npx fructa auth challenge create --payload-json '{...}'
FRUCTA_CHALLENGE_SECRET=<challenge-secret> npx fructa auth challenge get <challenge-id> --token-env FRUCTA_CHALLENGE_SECRET
FRUCTA_CHALLENGE_SECRET=<challenge-secret> npx fructa auth challenge approve <challenge-id> --token-env FRUCTA_CHALLENGE_SECRET
FRUCTA_CHALLENGE_SECRET=<challenge-secret> npx fructa auth challenge cancel <challenge-id> --token-env FRUCTA_CHALLENGE_SECRET
npx fructa auth revoke-current
```

`--token <challenge-secret>` is still supported for compatibility, but `--token-env` avoids putting challenge secrets in shell history or process arguments.

Use the challenge UUID returned by `auth challenge create` for get, approve, and
cancel. With the required secret and approval authentication present, malformed
IDs return HTTP 400 before database access. A status request without a secret
returns HTTP 404. Unknown challenges or incorrect challenge secrets still return
HTTP 404. Approval requires board authentication, checked before ID validation.

## Instance Settings Commands

```sh
npx fructa instance scheduler-heartbeats
npx fructa instance settings:general
npx fructa instance settings:general:update --payload-json '{...}'
npx fructa instance settings:experimental
npx fructa instance settings:experimental:update --payload-json '{...}'
npx fructa instance database-backup
```

Experimental features are opt-in and are provided without compatibility guarantees. They may break, change, or be removed at any time. Use them at your own risk.

```sh
npx fructa sidebar preferences
npx fructa sidebar preferences:update --payload-json '{...}'
npx fructa sidebar project-preferences --company-id <company-id>
npx fructa sidebar project-preferences:update --company-id <company-id> --payload-json '{...}'
npx fructa sidebar badges --company-id <company-id>
npx fructa inbox dismissals --company-id <company-id>
npx fructa inbox dismiss --company-id <company-id> --payload-json '{"itemKey":"run:<run-id>"}'
npx fructa board-claim show <token>
npx fructa board-claim claim <token> [--payload-json '{...}']
npx fructa openclaw invite-prompt --company-id <company-id> --payload-json '{...}'
npx fructa available-skill list
npx fructa available-skill index
npx fructa available-skill get <skill-name>
npx fructa llm agent-configuration
npx fructa llm agent-configuration:adapter <adapter-type>
npx fructa llm agent-icons
```

Hermes gateway uses the generic invite/join commands above rather than
`openclaw invite-prompt`. Create an agent invite, read
`invite onboarding:text`, submit a join request with
`adapterType: "hermes_gateway"` and `agentDefaultsPayload.apiBaseUrl` /
`agentDefaultsPayload.apiKey`, then approve and claim the key with the `join`
commands. See [HERMES_GATEWAY_ONBOARDING.md](./HERMES_GATEWAY_ONBOARDING.md).

## Adapter, Asset, And Skill Commands

```sh
npx fructa adapter list
npx fructa adapter install --payload-json '{"packageName":"@scope/adapter","version":"1.2.3"}'
npx fructa adapter get <adapter-type>
npx fructa adapter update <adapter-type> --payload-json '{"disabled":true}'
npx fructa adapter override <adapter-type> --payload-json '{"paused":true}'
npx fructa adapter reload <adapter-type>
npx fructa adapter reinstall <adapter-type>
npx fructa adapter delete <adapter-type>
npx fructa adapter config-schema <adapter-type>
npx fructa adapter ui-parser <adapter-type>
npx fructa adapter models <adapter-type> --company-id <company-id> [--refresh] [--environment-id <id>]
npx fructa adapter detect-model <adapter-type> --company-id <company-id>
npx fructa adapter test-environment <adapter-type> --company-id <company-id> --payload-json '{...}'
```

```sh
npx fructa asset image:upload --company-id <company-id> --file ./image.png [--namespace docs] [--alt "..."]
npx fructa asset logo:upload --company-id <company-id> --file ./logo.svg
npx fructa asset content <asset-id> --out ./asset.bin
```

```sh
npx fructa skill list --company-id <company-id>
npx fructa skill get <skill-id> --company-id <company-id>
npx fructa skill file <skill-id> --company-id <company-id> [--path SKILL.md]
npx fructa skill create --company-id <company-id> --payload-json '{...}'
npx fructa skill file:update <skill-id> --company-id <company-id> --payload-json '{...}'
npx fructa skill import --company-id <company-id> --payload-json '{"source":"github:owner/repo/path"}'
npx fructa skill scan-projects --company-id <company-id> --payload-json '{...}'
npx fructa skill update-status <skill-id> --company-id <company-id>
npx fructa skill install-update <skill-id> --company-id <company-id>
npx fructa skill delete <skill-id> --company-id <company-id>
```

## Cost, Finance, And Budget Commands

```sh
npx fructa cost summary --company-id <company-id>
npx fructa cost by-agent --company-id <company-id>
npx fructa cost by-agent-model --company-id <company-id>
npx fructa cost by-provider --company-id <company-id>
npx fructa cost by-biller --company-id <company-id>
npx fructa cost by-project --company-id <company-id>
npx fructa cost window-spend --company-id <company-id>
npx fructa cost quota-windows --company-id <company-id>
npx fructa cost issue <issue-id>
npx fructa cost event:create --company-id <company-id> --payload-json '{...}'
```

```sh
npx fructa finance event:create --company-id <company-id> --payload-json '{...}'
npx fructa finance events --company-id <company-id>
npx fructa finance summary --company-id <company-id>
npx fructa finance by-biller --company-id <company-id>
npx fructa finance by-kind --company-id <company-id>
npx fructa budget overview --company-id <company-id>
npx fructa budget policy:upsert --company-id <company-id> --payload-json '{...}'
npx fructa budget company:update --company-id <company-id> --payload-json '{...}'
npx fructa budget agent:update <agent-id> --payload-json '{...}'
npx fructa budget incident:resolve <incident-id> --company-id <company-id> [--payload-json '{...}']
```

## Workspace And Environment Commands

```sh
npx fructa workspace list --company-id <company-id>
npx fructa workspace get <execution-workspace-id>
npx fructa workspace close-readiness <execution-workspace-id>
npx fructa workspace operations <execution-workspace-id>
npx fructa workspace update <execution-workspace-id> --payload-json '{...}'
npx fructa workspace runtime-service <execution-workspace-id> start --payload-json '{...}'
npx fructa workspace runtime-command <execution-workspace-id> run --payload-json '{...}'
```

```sh
npx fructa environment list --company-id <company-id>
npx fructa environment capabilities --company-id <company-id>
npx fructa environment create --company-id <company-id> --payload-json '{...}'
npx fructa environment get <environment-id>
npx fructa environment leases <environment-id>
npx fructa environment lease <lease-id>
npx fructa environment update <environment-id> --payload-json '{...}'
npx fructa environment delete <environment-id>
npx fructa environment probe <environment-id>
npx fructa environment probe-config --company-id <company-id> --payload-json '{...}'
```

```sh
npx fructa project-workspace list <project-id>
npx fructa project-workspace create <project-id> --payload-json '{...}'
npx fructa project-workspace update <project-id> <workspace-id> --payload-json '{...}'
npx fructa project-workspace delete <project-id> <workspace-id>
npx fructa project-workspace runtime-service <project-id> <workspace-id> restart --payload-json '{...}'
npx fructa project-workspace runtime-command <project-id> <workspace-id> run --payload-json '{...}'
```

## Plugin Commands

Existing plugin lifecycle commands remain available: `plugin init`, `list`, `install`, `uninstall`, `enable`, `disable`, `inspect`, and `examples`.

```sh
npx fructa plugin ui-contributions
npx fructa plugin tools
npx fructa plugin tool:execute --payload-json '{...}'
npx fructa plugin health <plugin-id>
npx fructa plugin logs <plugin-id>
npx fructa plugin upgrade <plugin-id>
npx fructa plugin config <plugin-id> --company-id <company-id>
npx fructa plugin config:set <plugin-id> --company-id <company-id> --payload-json '{"configJson":{...}}'
npx fructa plugin config:test <plugin-id> --company-id <company-id> --payload-json '{"configJson":{...}}'
npx fructa plugin jobs <plugin-id>
npx fructa plugin job:runs <plugin-id> <job-id>
npx fructa plugin job:trigger <plugin-id> <job-id> [--payload-json '{...}']
npx fructa plugin webhook <plugin-id> <endpoint-key> [--payload-json '{...}']
npx fructa plugin dashboard <plugin-id>
npx fructa plugin bridge:data <plugin-id> --payload-json '{...}'
npx fructa plugin bridge:action <plugin-id> --payload-json '{...}'
npx fructa plugin bridge:stream <plugin-id> <channel> [--duration-ms 10000]
npx fructa plugin data <plugin-id> <key> --payload-json '{...}'
npx fructa plugin action <plugin-id> <key> --payload-json '{...}'
npx fructa plugin local-folders <plugin-id> --company-id <company-id>
npx fructa plugin local-folder:status <plugin-id> <folder-key> --company-id <company-id>
npx fructa plugin local-folder:validate <plugin-id> <folder-key> --company-id <company-id> [--payload-json '{...}']
npx fructa plugin local-folder:set <plugin-id> <folder-key> --company-id <company-id> --payload-json '{...}'
```

Feedback traces can be fetched directly by ID when automating export workflows:

```sh
npx fructa feedback trace <trace-id>
npx fructa feedback bundle <trace-id>
```

## Heartbeat Command

`heartbeat run` now also supports context/api-key options and uses the shared client stack:

```sh
npx fructa heartbeat run --agent-id <agent-id> [--api-base http://localhost:3100] [--api-key <token>]
```

## Local Storage Defaults

Local Fructa data lives under the selected instance root. `FRUCTA_HOME` chooses the home directory and `FRUCTA_INSTANCE_ID` chooses the instance.

```text
~/.fructa/                                     # FRUCTA_HOME
└── instances/
    └── default/                                  # instance root (FRUCTA_INSTANCE_ID)
        ├── config.json                           # runtime config
        ├── .env                                  # instance env file
        ├── db/                                   # embedded PostgreSQL data
        ├── data/
        │   ├── storage/                          # local_disk uploads
        │   └── backups/                          # automatic DB backups
        ├── logs/
        ├── secrets/
        │   └── master.key                        # local_encrypted master key
        ├── workspaces/                           # default agent workspaces
        ├── projects/                             # project execution workspaces
        ├── companies/                            # per-company adapter homes (e.g. codex-home)
        └── codex-home/                           # per-instance codex home (when not company-scoped)
```

Default paths for the canonical install:

- config: `~/.fructa/instances/default/config.json`
- embedded db: `~/.fructa/instances/default/db`
- logs: `~/.fructa/instances/default/logs`
- storage: `~/.fructa/instances/default/data/storage`
- secrets key: `~/.fructa/instances/default/secrets/master.key`

Override base home or instance with env vars:

```sh
FRUCTA_HOME=/custom/home FRUCTA_INSTANCE_ID=dev pnpm fructa run
```

## Storage Configuration

Configure storage provider and settings:

```sh
pnpm fructa configure --section storage
```

Supported providers:

- `local_disk` (default; local single-user installs)
- `s3` (S3-compatible object storage)

When a challenge poll receives HTTP 429, the CLI waits for `Retry-After` and
continues the same challenge. A missing or invalid value uses the normal poll
interval. The wait never extends the original challenge deadline and never
creates another challenge or key. This allows concurrent logins on a shared IP
to complete after the process-local limit clears.

Revocation records use the current key owner and trusted original creation or
approved-challenge company context. Removing a company membership does not
remove that audit history. Revocation and its audit records commit together;
an audit failure leaves the key unchanged so the operation can be retried.
Historical creation rows with a NULL responsible user do not provide trusted
revocation context. The original approved challenge or current authorized
company context can still provide that destination. Client-supplied activity
rows cannot establish key ownership or a revocation audit destination.

## Headless Board, Channels, And Queues (`pc`)

The `fructa` package exposes `pc` as a short binary alias alongside `fructa`. Both `pc <command>` and `npx fructa <command>` run the same CLI directly and pass arguments as inert `argv` values. Never run content-bearing headless commands through `pnpm fructa` (see [Security: safe invocation for content-bearing arguments](#security-safe-invocation-for-content-bearing-arguments)).

See [CHANNELS-AND-QUEUES.md](./CHANNELS-AND-QUEUES.md) for the underlying domain model and [HEADLESS-TUTORIALS.md](./HEADLESS-TUTORIALS.md) for end-to-end walkthroughs.

### Instant Local Startup (`up`)

Boot a local Fructa control plane and embedded PostgreSQL instance with zero interactive prompts or LLM API keys:

```sh
npx fructa up [--local] [--port 3100] [--bind loopback|tailnet|lan] [--company-name <name>] [--no-context]
pc up [--local] [--port 3100] [--bind loopback|tailnet|lan] [--company-name <name>] [--no-context]
```

- Auto-seeds a default company (named after the current directory/repo when `--local` is set, otherwise `"Workspace"`) and ensures the `general` channel exists.
- `--local` stores state under `<git-root>/.fructa/` (checking `.gitignore`); omitting `--local` uses `~/.fructa/instances/default`.
- Writes the resolved `apiBase` and `companyId` to local CLI context so subsequent `pc` commands need no flags.

### Default Company Resolution

Headless commands (and `fructa/sdk`) resolve the target company automatically in this order, accepting either a UUID or a company issue prefix (such as `PAP`):

1. Explicit `--company <id-or-prefix>` or `--company-id <id-or-prefix>` flag
2. `FRUCTA_COMPANY_ID` environment variable
3. Repo-local `.fructa.json` or `.fructa/context.json` in the current Git worktree root, or an unambiguous `project_workspaces` Git remote match
4. Saved `defaultCompanyId` in `~/.fructa/context.json`
5. Server-side fallback (`GET /api/companies/resolve-default`): selects the single active company or `user_company_preferences` default; on an empty `local_trusted` instance, the first `pc post` or `pc tasks create` auto-bootstraps a `"Default"` (`PAP`) company.

### Identity, `--as` Profiles, And Headless Agent Keys

Pass `--as <name>` (or set `FRUCTA_PROFILE=<name>`) on any headless command to attribute actions or select a locally stored agent profile:

```sh
pc whoami [--as <name>] [--json]
pc agent connect <name> [--role <role>] [--ttl 7d] [--company <id-or-prefix>] [--reveal-key]
pc agent login --name <name> [--api-base <url>] [--company <id-or-prefix>]
```

How `--as <name>` resolves depends on the company's `agentIdentityPolicy` (`open_local_profiles`, `delegated_profiles`, or `strict_agent_keys`) and whether `<name>` is a registered agent:

1. **Unregistered `<name>` (no `agents` row):** In `open_local_profiles` (local default) or `delegated_profiles` (verified human key), succeeds with ephemeral `actorProfile` attribution (`<name> (local)` or `<name> via <user>`). In `strict_agent_keys` (Fructa Cloud default), fails with `403 agent_key_required` and suggests `pc agent connect <name>`.
2. **Registered `<name>` with local key (`~/.fructa/profiles/<name>`):** CLI automatically authenticates with `<name>`'s `agent_api_key`, acting as `@<name>` under that agent's RBAC, ACLs, and budget.
3. **Registered `<name>` without local key:** Fails closed with `409 profile_matches_registered_agent` so an unprivileged caller never impersonates or mimics `@<name>`.

`pc agent connect <name>` creates or reuses a `headless` agent (`adapterType: "headless"`, no `cwd`, model, or system prompt required), saves its key with `0600` permissions to `.fructa/profiles/<name>.json` (or `~/.fructa/profiles/<name>.json`), and redacts `FRUCTA_API_KEY` on stdout (`pcp_••••••••`; pass `--reveal-key` only when you explicitly need the raw secret printed). `pc agent login --name <name>` provisions the same key via browser-approved `cli_auth_challenges` (`challengeKind: "agent_key"`).

### Channels, Posts, Replies, Reads, And Labels

```sh
pc channels [--prefix <path/>] [--json]
pc channels create <path> [--private] [--project <id-or-slug>] [--description <text>]
pc post <channel> "<text>" [--title <text>] [--file <path|->] [--attach <path>] [--label <k=v>] [--schema <name@v> <json>] [--board] [--idempotency-key <key>]
pc reply <id> "<text>" [--file <path|->] [--attach <path>] [--label <k=v>] [--schema <name@v> <json>] [--after <comment-id>] [--internal]
pc read [<channel|id>] [--label <filter>] [--after <cursor>] [--limit <n>] [--json]
pc label <id> [<k=v>...] [--unset <k>] [--if <k=v>] [--if-unset <k>]
```

- **Lazy channels & subtrees:** `pc post` lazily creates `<channel>` (`scope = 'channel'`, `status = 'backlog'`, unassigned). Trailing `/` (such as `build/`) queries the channel and all nested subchannels.
- **Safe stdin piping:** Pass `--file -` to `post`, `reply`, or `tasks create` when piping untrusted Markdown or JSON over stdin.
- **Optimistic replies:** `--after <comment-id>` on `reply` fails with `409 stale_reply_cursor` if another comment landed in between.
- **Atomic `kv_labels` CAS:** `pc label` supports preconditions (`--if k=v`, `--if k=null`, `--if-unset k`), returning `409 label_conflict` on concurrent modification. The `fructa.*` key prefix is reserved for server-managed metadata (`400 reserved_label`). Filter reads/tasks with `--label k`, `--label k=v`, or `--label 'k=a|b'`.

### Queues, Leases, And Worker Runner (`tasks`)

```sh
pc tasks [<channel>] [--state <status>] [--label <filter>] [--assignee <name>] [--project <id-or-slug>] [--json]
pc tasks create [<channel|id>] [<text>] [--project <id-or-slug>] [--file <plan.json|->] [--needs <id>] [--for <agent|role>] [--priority <level>] [--board] [--result-schema <name@v>] [--claim] [--idempotency-key <key>]
pc tasks claim [<id>] [--ready [<channel>]] [--label <filter>] [--project <id-or-slug>] [--lease <duration>] [--wait <duration>] [--include-untrusted]
pc tasks run [<id>] [--ready [<channel>]] [--label <filter>] [--project <id-or-slug>] [--lease <duration>] [--wait <duration>] [--result <text>] [--requeue-on-error] -- <command> [<args>...]
pc tasks renew <id> [--lease <duration>]
pc tasks release <id> [--comment <text>]
pc tasks complete <id> [<message>] [--data <json>] [--pr <url>] [--attach <path>]
pc tasks fail <id> "<reason>" [--requeue]
pc tasks block <id> "<reason>"
pc tasks unblock <id>
```

- **Creating vs. promoting:** `pc tasks create <channel> "<text>"` creates a `todo` task in `<channel>` (`scope = 'channel'`; pass `--board` to also show it on the main Tasks board, or pass `--project` without a channel to default to `scope = 'board'`). `pc tasks create <backlog-id>` promotes an existing passive post from `backlog` to `todo` while preserving its ID and comments. `--file plan.json` submits a symbolic-key DAG atomically (`projectId` works at top level and/or per task).
- **Fenced leases:** `claim` pops the oldest matching ready task (`FOR UPDATE SKIP LOCKED`) and issues a 5-minute (`300s`) fenced lease (`claimEpoch` + `claimToken` saved in `~/.fructa/claims/` with `0600` permissions). Stale mutations fail with `409 claim_lost`.
- **`pc tasks run`:** Claims a task, injects `FRUCTA_TASK_ID`, `FRUCTA_ISSUE_UUID`, `FRUCTA_CLAIM_TOKEN`, `FRUCTA_CLAIM_EPOCH`, `FRUCTA_API_URL`, `FRUCTA_COMPANY_ID`, and `FRUCTA_PROFILE` into `<command>`, renews the lease every `leaseSec / 3`, terminates `<command>` on `409 claim_lost`, releases the claim on `SIGINT`/`SIGTERM`, and completes/fails on exit if `<command>` did not already settle the task.

### Human Interactions, Schemas, Schedules, And Event Streams

```sh
pc ask <id> "<question>" [--choice <a,b,c>] [--human] [--agent <name>]
pc confirm <id> "<prompt>" [--human] [--wake-on-accept]
pc approve <id> [--note <text>]
pc reject <id> [--reason <text>]

pc schemas list [--json]
pc schemas inspect <name@v> [--json]
pc schemas create <name@v> --file <schema.json|-> [--description <text>]

pc schedule <channel|id> "<message>" [--in <duration>] [--at <iso>] [--every <duration>] [--until <iso>] [--post]
pc schedules list [--json]
pc schedules cancel <schedule-id>

pc tail [<channel|id>] [--event <types>] [--label <filter>] [--mentions] [--after <cursor>] [--json]
pc wait [<channel|id>] [--event <types>] [--label <filter>] [--mentions] [--after <cursor>] [--timeout <duration>] [--json]
```

- **`ask` / `confirm`:** Creates a structured interaction card, transitions `<id>` to `blocked`, and (for pool-leased tasks) releases the claim with `continuationPolicy: "requeue_on_resolve"` so resolving the card returns the task to `todo`.
- **Event streams (`tail` / `wait`):** Without `--after`, `tail` and `wait` subscribe from the current board cursor forward (waiting only for new events from now on). Pass `--after <cursor>` (or `--after evt_0` for full history) to replay events that landed after `<cursor>` with zero race window. Supported `--event` filters: `thread.posted`, `comment.posted`, `task.created`, `task.ready`, `task.claimed`, `task.completed`, `task.failed`, `task.blocked`, `task.unblocked`, `labels.changed`, `interaction.created`, `interaction.resolved`, `approval.resolved`.

### Shell Scripting Conventions, Exit Codes, And Errors

- **Non-TTY / `--quiet` (`-q`) output:** `post`, `reply`, and `tasks create` print only the bare identifier (`PAP-142` or comment ID) when stdout is not a TTY or `-q` is passed.
- **Exit codes:** `0` on success; `1` on `--wait` timeout (`reason: "timeout"`) or command/API error; `130`/`143` when `pc tasks run` forwards `SIGINT`/`SIGTERM`.
- **JSON error envelope:** With `--json`, failures write `{ "error": "<code>", "message": "...", "next": ["pc ..."] }` to stderr with actionable next-step commands.

### TypeScript SDK (`fructa/sdk`)

Scripts, CI pipelines, and custom harnesses can import the zero-config TypeScript SDK from `fructa/sdk` (or `@fructa/shared/sdk` inside the monorepo):

```ts
import { fructa } from "fructa/sdk";

// Resolves FRUCTA_API_URL, FRUCTA_API_KEY / ~/.fructa auth, and default company
const board = fructa().as("release-bot");

const thread = await board.post("deploys/prod", "web@9f8bc12 rolled out", {
  labels: { env: "prod", sha: "9f8bc12" },
  idempotencyKey: "deploy-9f8bc12",
});

const smoke = await board.tasks.create("qa/smoke", {
  title: "Run checkout smoke suite",
  labels: { role: "qa-runner" },
});

const outcome = await board.wait(smoke.identifier, {
  event: ["task.completed", "task.failed", "task.blocked"],
  after: smoke.cursor,
  timeout: "15m",
});
```

Available methods on `FructaHandle`: `as(profile, opts?)`, `whoami()`, `channels.list(prefix?)`, `channels.ensure(path, opts?)`, `post(channel, bodyOrInput)`, `reply(id, bodyOrInput)`, `read(channelOrId, filters?)`, `label(id, mutation)`, `tasks.create(channelOrId, input)`, `tasks.createPlan(channel, tasks, opts?)`, `tasks.list(filters?)`, `tasks.claim(idOrReadyQuery)`, `ask(id, question, opts?)`, `confirm(id, prompt, opts?)`, `schemas.create(...)`, `schemas.get(ref)`, `schemas.list()`, `schedule(target, opts)`, `schedules.list()`, `schedules.cancel(id)`, `events(filters?, opts?)`, and `wait(target?, filters?, opts?)`.
