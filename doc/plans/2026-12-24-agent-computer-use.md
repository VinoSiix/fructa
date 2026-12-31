# Agent computer use (Grok-Bot style) — plan

Date: 2026-12-24. Status: proposed, not started.

## Goal

Agents get a computer of their own and physically click around in it, like the
Grok Bot demo: the agent sees a screen, moves a pointer, clicks, and types, and
the human can watch it happen in the Fructa chat thread.

## What exists today

- No computer-use tooling in the runner or adapters (no screenshot/click/type
  tools, no display plumbing).
- Closest surface: the Browserless connector catalog (hosted browser pages).
- The runner already streams tool calls, has approval gates, an activity log,
  and per-run execution workspaces; chat renders activity groups and cards.
- This machine (Omarchy / Hyprland, Wayland): `grim`, `slurp`, `wtype`,
  `hyprctl` installed; `ydotool` (pointer injection via uinput) NOT installed;
  its daemon inactive. xdotool-style X11 stacks do not apply to the host.
- The local model gateway (`local/qwopus-q6-vision`) has no computer-use API;
  the control loop must be driven by Fructa tools the agent calls.

## Architecture

One native runner tool group, two interchangeable backends behind it:

1. `computer_screenshot` — backend returns a PNG path/bytes.
2. `computer_click` (x, y, button), `computer_move`, `computer_type` (text),
   `computer_keys` (chord), `computer_scroll`.

Backends:

- **Sandboxed display (default, recommended).** One container per agent run
  with Xvfb + a window manager + x11vnc (or headless Wayland + a virtual
  pointer via uinput inside the container). The agent's "computer" is that
  display; the host desktop is never touched. Isolation is the safety gate, so
  clicks need no per-action approval; destructive host-side effects (posting,
  spending, repo pushes) stay behind the existing approval gates.
- **Host desktop (opt-in, gated).** `grim` for screenshots, `wtype` for
  typing, `hyprctl`/`ydotool` for pointer. Requires installing `ydotool` +
  running `ydotoold` and adding the runner user to `input`. Every click/type
  passes an approval gate first, and the gate UI shows the current screenshot
  so the human approves what the agent is about to do. Not the default.

Visibility (the Grok-Bot part): each screenshot the backend produces is
attached to the chat thread as an activity row thumbnail; the live view shows
the latest frame with a "computer" badge. Optional later: a live VNC-style
view of the sandbox display.

## Slices

1. **Tool group + sandbox backend + chat frames.** Runner semantic tool
   group (`request_human_input`-style catalog entry), container provisioning
   (Xvfb + WM + x11vnc), screenshot/click/type implementation, chat rendering
   of frames. Acceptance: an agent run in a sandboxed container answers a
   task that requires clicking through two UIs, and the thread shows the
   frames it saw.
2. **Host backend + gates.** ydotool prerequisites, approval-gate UI with the
   screenshot inline, opt-in flag per agent/company.
3. **Live view.** Streaming frame preview (or VNC embed) in the chat thread;
   pause/resume/stop affordances wired to the run lifecycle.

## Risks

- Container image and display stack provisioning is the heaviest lift; keep it
  to one base image (Xvfb + openbox + x11vnc + chromium).
- Coordinate math: screenshots are DPR-scaled; the tool contract must state
  logical pixels and scale internally.
- Prompting: agents type slow and click wrong; budget a retry loop and cap
  actions per turn to keep runs bounded.
- Provider models without vision can't use it; gate the tool group on model
  vision support.

## Open decisions

- Sandbox runtime: plain docker/podman on this machine vs a managed runner.
- Whether frame thumbnails live in the thread (proposed) or a side panel.
- Cost/latency budget for screenshots per turn.