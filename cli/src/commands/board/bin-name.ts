import path from "node:path";

export function isPcBinary(argv: string[] = process.argv): boolean {
  if (process.env.FRUCTA_CLI_PERSONA === "pc") {
    return true;
  }
  const binPath = argv[1] ?? "";
  if (!binPath) return false;
  const binName = path.basename(binPath).replace(/\.(?:js|mjs|cjs|ts)$/i, "");
  return binName === "pc";
}

/** The name the user actually invoked, for copy-paste hints and usage lines. */
export function cliCommandName(argv: string[] = process.argv): "pc" | "fructa" {
  return isPcBinary(argv) ? "pc" : "fructa";
}
