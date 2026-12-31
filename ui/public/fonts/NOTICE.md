# Bundled UI Fonts

Fructa bundles Inter for the board UI so screenshots and packaged installs use
the same sans-serif text stack without relying on host font packages.

## Inter

- Upstream project: https://github.com/rsms/inter
- Version: v4.1
- Source files:
  - https://raw.githubusercontent.com/rsms/inter/v4.1/docs/font-files/InterVariable.woff2
  - https://raw.githubusercontent.com/rsms/inter/v4.1/docs/font-files/InterVariable-Italic.woff2
- License: SIL Open Font License 1.1
- License text: bundled verbatim as `Inter-OFL.txt` beside this file (upstream:
  https://github.com/rsms/inter/blob/v4.1/LICENSE.txt)

Redistribution note: Inter is redistributed under the SIL Open Font License 1.1.
The bundled WOFF2 files are included unmodified from the upstream v4.1 release.

### Unicode-range subsets

The board UI loads one subset per script instead of the all-scripts faces: a
Latin page fetches `InterVariable-Latin.woff2` (132 kB) rather than the 352 kB
upright face, and italic surfaces fetch `InterVariable-Italic-Latin.woff2`
(147 kB) rather than 388 kB. The full faces above are not served: they live
unmodified in `ui/vendor/fonts` (outside `public/`, so they no longer ride in
`ui/dist`) as the subset tool's input. `avatarsfructa.html` and the runner
history-asset pipeline source the Latin subset. See `doc/ui-internals.md`.

The subsets are derived by `ui/scripts/subset-inter-fonts.py` from the
unmodified upstream files with fontTools 4.69 (brotli woff2 flavor). Ranges are
the ranges Google Fonts serves for Inter, extended so the union covers the
full upstream cmap minus Private Use Area glyphs (combining diacritics ride
with latin-ext; remaining symbol ranges ride with latin). Subsets keep the
upstream name and license tables; redistribution terms are unchanged.
Regenerate with `PYTHONPATH=<fonttools+brotli dir> python3 ui/scripts/subset-inter-fonts.py`;
the script re-derives the subsets and fails when `ui/src/index.css` unicode-ranges
drift from what it generates.

## Paper Mono

- Upstream project: https://github.com/paper-design/paper-mono
- Version: v1.000
- Release archive: https://github.com/paper-design/paper-mono/releases/download/v1.000/paper-mono-v1.000.zip
- Archive SHA-256: `8642652985dc87bf4cfd07c89942899e611c3c774fc25284c0dd4fe86a993a13`
- Source file: `fonts/webfonts/PaperMono[wght].woff2`, bundled without modification as `PaperMono-Variable.woff2`
- License: SIL Open Font License 1.1; included in `PaperMono-OFL.txt`

The refreshed task-row specimen uses this variable webfont for task identifiers.
It supports upright weights 100–800. Existing uses of the system monospace stack
remain unchanged until their design is reviewed.
