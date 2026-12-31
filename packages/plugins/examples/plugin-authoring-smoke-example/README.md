# Plugin Authoring Smoke Example

A Fructa plugin

## Development

```bash
pnpm install
pnpm dev            # watch builds
pnpm dev:ui         # local dev server with hot-reload events
pnpm test
```

## Install Into Fructa

```bash
npx fructa plugin install ./
```

## Build Options

- `pnpm build` uses esbuild presets from `@fructa/plugin-sdk/bundlers`.
- `pnpm build:rollup` uses rollup presets from the same SDK.
