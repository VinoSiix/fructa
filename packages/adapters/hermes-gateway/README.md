# Hermes Gateway Adapter Compatibility Shim

`@fructa/adapter-hermes-gateway` is a deprecated compatibility shim.

Use `@fructa/hermes-fructa-adapter` for new installs and import gateway
entrypoints from `@fructa/hermes-fructa-adapter/gateway`. The adapter
type remains `hermes_gateway`; only package ownership changed.

`hermes_gateway` is for an already-running Hermes API server. It does not start
the local Hermes CLI. If Fructa should launch local `hermes chat` as a child
process, use `hermes_local` from `@fructa/hermes-fructa-adapter`
instead.

The shim preserves the legacy exports for one release:

- `.`
- `./server`
- `./ui`
- `./cli`
- `./ui-parser`

These exports forward to the unified Hermes package. Existing
`@fructa/adapter-hermes-gateway` plugin installs should continue to load
during the compatibility window, but should migrate to
`@fructa/hermes-fructa-adapter` before the shim is removed.
