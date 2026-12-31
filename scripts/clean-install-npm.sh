#!/bin/bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PC_INSTALL_DRIVER="${PC_INSTALL_DRIVER:-source}"

PC_TEST_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/fructa-clean-install.XXXXXX")"
PC_HOME="$PC_TEST_ROOT/home"
PC_CACHE="$PC_TEST_ROOT/npm-cache"
mkdir -p "$PC_HOME" "$PC_CACHE"
trap 'rm -rf "$PC_TEST_ROOT"' EXIT

export HOME="$PC_HOME"
export FRUCTA_HOME="$PC_HOME/.fructa"
export npm_config_cache="$PC_CACHE"
export npm_config_userconfig="$PC_HOME/.npmrc"
export PATH="$PC_HOME/.local/bin:$PATH"

if [ "$PC_INSTALL_DRIVER" = "published" ]; then
  (cd "$PC_TEST_ROOT" && npx --yes --registry https://registry.npmjs.org fructa install)
else
  (cd "$REPO_ROOT" && pnpm fructa install --yes)
fi

test -x "$PC_HOME/.local/bin/fructa"
test -L "$FRUCTA_HOME/cli/current"
test -f "$FRUCTA_HOME/cli/install.json"
fructa --version

mkdir -p "$FRUCTA_HOME/instances/default"
touch "$FRUCTA_HOME/instances/default/user-data-marker"
(cd "$REPO_ROOT" && pnpm fructa uninstall)

test ! -e "$FRUCTA_HOME/cli"
test ! -e "$PC_HOME/.local/bin/fructa"
test -f "$FRUCTA_HOME/instances/default/user-data-marker"
