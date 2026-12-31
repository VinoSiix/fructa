import { useSyncExternalStore } from "react";

import { DEFAULT_LOCALE, loadLocaleMessages, localeMessages } from "./locales";

type TranslationOptions = {
  defaultValue?: string;
  [key: string]: unknown;
};

let currentLocale: string = DEFAULT_LOCALE;
const listeners = new Set<() => void>();

function lookup(messages: unknown, key: string): string | undefined {
  let value: unknown = messages;
  for (const part of key.split(".")) {
    if (!value || typeof value !== "object") return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === "string" ? value : undefined;
}

function interpolate(template: string, options: TranslationOptions) {
  if (!template.includes("{{")) return template;
  return template.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (match, name: string) => {
    const value = options[name];
    return value === undefined || value === null ? match : String(value);
  });
}

export function t(key: string, options: TranslationOptions = {}): string {
  const messages = localeMessages[currentLocale] ?? localeMessages[DEFAULT_LOCALE];
  const translated = lookup(messages, key) ?? lookup(localeMessages[DEFAULT_LOCALE], key);
  if (translated === undefined) {
    return typeof options.defaultValue === "string" ? options.defaultValue : key;
  }
  return interpolate(translated, options);
}

export async function changeLanguage(locale: string) {
  if (locale === currentLocale && locale in localeMessages) return;
  await loadLocaleMessages(locale);
  currentLocale = locale;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTranslation() {
  useSyncExternalStore(subscribe, () => currentLocale, () => DEFAULT_LOCALE);
  return { t };
}

export const i18n = {
  get language() {
    return currentLocale;
  },
  t,
  changeLanguage,
};
