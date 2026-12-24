import { cookies } from "next/headers";
import { LOCALE_COOKIE, resolveLocale, type Locale } from "./config";
import fr, { type Messages } from "./fr";
import en from "./en";

const dictionaries: Record<Locale, Messages> = { fr, en };

/** Langue et dictionnaire courants, lus dans le cookie `locale` (français par défaut). */
export async function getI18n(): Promise<{ locale: Locale; messages: Messages }> {
  const store = await cookies();
  const locale = resolveLocale(store.get(LOCALE_COOKIE)?.value);
  return { locale, messages: dictionaries[locale] };
}
