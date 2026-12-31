---
name: complain
description: Record brief internal feedback about agent tooling or workspace friction when requested or when an issue disrupts a task. Excludes sensitive data.
---

# Agent Feedback

Use this skill to log concise internal notes about tooling, environment, or harness friction encountered during a task.

## Guidelines

- Keep notes brief and focused on the tooling or environment issue, not on people.
- Never include secrets, credentials, private prompts, user data, or verbatim external content.
- Use `suggestion-box` instead when proposing a concrete improvement.
- Only log feedback when appropriate for your workspace policy, and answer truthfully if asked what was logged.

## Recording feedback

If native tools are available, call `submit_complaint` with `body` and a unique `idempotencyKey`. Otherwise resolve `scripts/submit-agent-commentary.mjs` from the installed **fructa** operational skill directory and pass the note on standard input.
