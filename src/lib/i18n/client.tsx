"use client";

import { createContext, useContext } from "react";
import type { Locale } from "./config";
import en from "./en";
import fr, { type Messages } from "./fr";

type I18nValue = { locale: Locale; messages: Messages };

const dictionaries: Record<Locale, Messages> = { fr, en };
const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return (
    <I18nContext.Provider value={{ locale, messages: dictionaries[locale] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("I18nProvider manquant");
  return value;
}

export function useMessages(): Messages {
  return useI18n().messages;
}

export function useLocale(): Locale {
  return useI18n().locale;
}
