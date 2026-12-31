import en from "./locales/en.json";
import { assertValidLocaleMessages } from "./locale-validation";

export const DEFAULT_LOCALE = "en" as const;

const localeLoaders = import.meta.glob(["./locales/*.json", "!./locales/en.json"], {
  import: "default",
}) as Record<string, () => Promise<unknown>>;

const allLocales = Object.keys(localeLoaders)
  .map((path) => path.match(/\/([A-Za-z0-9_-]+)\.json$/)?.[1])
  .filter((locale): locale is string => Boolean(locale))
  .sort();

export const supportedLocales = allLocales.includes(DEFAULT_LOCALE)
  ? allLocales
  : [DEFAULT_LOCALE, ...allLocales];

// English is the only locale needed for first paint. Other bundles are fetched
// and validated on first use so the initial JS payload stays small.
export const localeMessages: Record<string, unknown> = {
  [DEFAULT_LOCALE]: en,
};

export async function loadLocaleMessages(locale: string): Promise<unknown> {
  if (locale in localeMessages) return localeMessages[locale];
  const loader = localeLoaders[`./locales/${locale}.json`];
  if (!loader) {
    throw new Error(`Unsupported locale: ${locale}`);
  }
  const messages = await loader();
  try {
    assertValidLocaleMessages(messages);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid ${locale} locale messages: ${message}`);
  }
  localeMessages[locale] = messages;
  return messages;
}
