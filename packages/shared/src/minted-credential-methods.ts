import awsDefinition from "./app-definitions/aws.json" with { type: "json" };
import type { AppDefinition } from "./types/app-definition.js";

/**
 * Apps whose connection methods mint provider credentials (`credentialMinter`,
 * AWS role): those setups save a draft first because the provider must trust a
 * connection that already exists. Only apps declaring such methods belong
 * here. Kept as direct per-file JSON imports so schema validators can resolve
 * the minter predicate without pulling the ~1 MB generated app catalog.
 * Pinned to `APP_DEFINITIONS` by `minted-credential-methods.test.ts`.
 */
const MINTED_CREDENTIAL_APP_DEFINITIONS: readonly AppDefinition[] = [
  awsDefinition,
] as unknown as AppDefinition[];

/** Minted-credential methods (AWS role) save a draft first: the provider must trust a connection that already exists. */
export function methodMintsCredentials(galleryKey: unknown, methodKey: unknown): boolean {
  if (typeof galleryKey !== "string" || typeof methodKey !== "string") return false;
  return Boolean(MINTED_CREDENTIAL_APP_DEFINITIONS.find((app) => app.slug === galleryKey)?.methods
    .find((method) => method.key === methodKey)?.credentialMinter);
}