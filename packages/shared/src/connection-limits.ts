/**
 * Catalog-free connection limits shared by the UI and validators. Kept out of
 * `validators/tool-access.ts` so importing the limit does not evaluate the
 * tool-access schemas and the generated app catalog.
 */
export const DEDICATED_ACCOUNT_SHARE_LIMIT = 1000;
