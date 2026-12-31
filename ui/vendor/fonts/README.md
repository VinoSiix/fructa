# Upstream font sources (not served)

Unmodified rsms/inter v4.1 WOFF2 faces. These files are build/pipeline inputs
only - they live outside `ui/public` so they are never copied into the served
app surface (`ui/dist`):

- `ui/scripts/subset-inter-fonts.py` derives the served per-script subsets in
  `ui/public/fonts` from them.
- The runner history-asset pipeline (`tests/runner-e2e`) stages
  `InterVariable.woff2` as the bundle asset `assets/InterVariable.woff2`.

Provenance, upstream URLs, license (SIL Open Font License 1.1) and the subset
policy: `ui/public/fonts/NOTICE.md`.