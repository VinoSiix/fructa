# Fork notes

Fructa is the `VinoSiix/fructa` fork of MIT-licensed
[Paperclip](https://github.com/paperclipai/paperclip). The product is branded
Fructa: a local-first control plane for teams of AI agents. The original licence
and copyright are preserved in `LICENSE`.

## What this fork owns

Product identity, onboarding, local-first defaults, and user-facing copy:

- Fructa branding: mark, wordmark, favicon, titles, and CLI copy.
- The produce crew and its state drawings (`ui/src/lib/fructa-crew.ts`).
- Interface directions (Market, Grove, Orchard, Fructa) and shell polish.
- Local-first onboarding: installed harnesses, local gateways, and clearer
  first-run failures.
- OpenCode 2.x compatibility and startup/packaging fixes needed by local installs.

Everything else — orchestration, persistence, adapters, plugins, plugins SDK,
skills catalog, and teams catalog — follows the inherited Paperclip
architecture. Prefer plugin-level changes over core changes; see
`rules/prefer-plugins-over-core.mdc`.

## Upstream state

Upstream is `https://github.com/paperclipai/paperclip.git`. A fresh clone only
has `origin`; add the upstream remote before running the commands below:

```sh
git remote add upstream https://github.com/paperclipai/paperclip.git
```

**This repository does not share git history with upstream.** The fork was
imported as a single squashed snapshot commit rather than as a clone of
upstream history. As a result:

- `git merge-base HEAD upstream/master` exits 1 (unrelated histories).
- `git merge upstream/master` will not fast-forward or produce a meaningful
  merge; it would try to join two independent root histories.

Check the current gap with:

```sh
git fetch upstream
git rev-list --count HEAD..upstream/master
```

## Syncing upstream

Until history is rebuilt, treat upstream as a reference, not a merge source.
For a targeted upstream fix, inspect it and port it by hand:

```sh
git fetch upstream
git log --oneline HEAD..upstream/master -- <path>
git show upstream/master:<path>   # compare before porting
```

If the fork should track upstream long-term, rebuild history once by replaying
the fork-owned changes from `git diff` onto a fresh checkout of `upstream/master`:

1. Start a branch from `upstream/master` in a separate worktree.
2. Apply the fork-owned paths (branding, `ui/src/lib/fructa-crew.ts`, onboarding,
   local-first server changes) as normal commits.
3. Verify with `pnpm typecheck` and focused tests, then make that branch the new
   canonical fork branch.

Until then, do not advertise `upstream` as mergeable history.
