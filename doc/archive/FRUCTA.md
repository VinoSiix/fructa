# Fructa — working plan

Fructa starts from Paperclip's MIT-licensed codebase and changes the
product where it feels distracting, opaque or needlessly hard to start. Fork
ownership and upstream state are recorded in `FORK.md`.

## Design direction

**A crew, not mascots.** Fructa agents are twelve illustrated produce characters
(banana, apple, pear, orange, strawberry, cherry, grapes, peach, avocado,
watermelon, carrot, pineapple) drawn flat with ink outlines. Each agent's
persisted palette picks its character; each runtime state picks the drawing
(idle, working, thinking, waiting for approval, asleep, done). The onboarded
help, the agent list, chat and mention chips all wear the same crew.

**Local first.** A new install should be useful with the models already on the
machine: a local OpenAI-compatible gateway, OpenCode, Grok, or any supported
harness. Cloud accounts are optional, never the default gate.

**One clear path.** Onboarding asks only what is needed to reach a first runnable
agent. Every provider choice is visible in plain language and every failure says
what happened and what to do next.

## Done in this pass

- Fructa identity: three-chevron mark, lowercase wordmark, favicon, document
  title, startup recovery copy and animated loading mark.
- Fructa crew: replaced the rendered mascot with twelve produce characters and
  six state drawings per character. Agent avatars, agent characters, the
  onboarding hero, and chat mention chips resolve through
  `ui/src/lib/fructa-crew.ts` (palette → character, state → drawing). Custom
  avatar uploads still win.
- OpenCode 2.x compatibility: a run that rejects `--dir` retries from the
  working directory, so Fructa works with OpenCode 2.5.1 without a wrapper.
  Covered by a regression test in the adapter suite.
- Working plan documented here; upstream README preserved.
- Onboarding connect step: ten connectable model sources laid out as a
  `123 / 456 / 789 / 0 Local` numberpad with real brand marks, keyboard
  shortcuts, and height-aware layout that keeps the grid clear of the footer.
- Large crew characters animate subtly in their current state (idle, working,
  thinking, waiting, asleep, done); the dashboard welcome and agent roster show
  the crew more prominently.
- Local-first defaults inside: `fructa test-drive` and onboarding accept local
  harness logins without a cloud key, OpenCode models may use any configured
  provider, project workspace paths expand `~` and reject `$HOME`/system roots
  with remediation, embedded pending migrations default to applying, and the
  migration runtime verifies PostgreSQL ownership before reusing a live cluster.

## Interface directions

Three complete directions, all built on the produce crew, switchable in the
account menu (and from the onboarding style orb):

- **Market** — produce-market stationery: warm paper, crate-green rail,
  hairline ink outlines, restrained tomato accent, circular sticker avatars.
- **Grove** — naturalist field guide: parchment, ink-green type, serif display
  headings, specimen-plate avatars.
- **Orchard** — neutral dark slate elevation matched to Reshaped's dark
  surface ladder, warm amber lamplight accent, crisp hairline borders.
- **Fructa** — dark default: #171717 canvas, near-black rail, white type,
  hairline white borders, light primary controls and 8px radii.

The existing Signal, Paper, Phosphor, Blueprint and Bloom styles remain.

Component layer for the directions: shadcn/ui primitives (existing Card,
Button, Badge, Dialog, …), React Bits `SpotlightCard` and `CountUp` (dashboard
metric and chart cards), and Reshaped `Badge` / `ProgressBar` inside the
dashboard metric descriptions, recoloured to Fructa tokens through the
`.fructa-rs` bridge.

## Next

1. Onboarding: expose all installed harnesses (Grok, OpenCode, local gateway)
   at the connect step, and allow a local endpoint without a custom-gateway
   detour.
2. Reduce first-run friction: sensible project workspace defaults instead of
   failing when the working dir is `$HOME`.
3. A focused visual pass on the agent list and run detail: less chrome, faster
   scanning, and unmistakably Fructa.
   The dashboard pass is done: spotlight metric/chart cards, animated counters,
   Reshaped status badges and budget progress bar, and frosted breadcrumbs.
4. Verify with local-model runs end to end and a screenshot pass at desktop and
   mobile sizes.
