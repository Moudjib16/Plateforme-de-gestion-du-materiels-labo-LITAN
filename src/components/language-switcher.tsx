"use client";

import { setLocale } from "@/lib/i18n/actions";
import { useLocale, useMessages } from "@/lib/i18n/client";

const names = { fr: "Français", en: "English" } as const;

/** LIT-26 : bascule français / anglais persistée dans le cookie `locale`. */
export function LanguageSwitcher() {
  const locale = useLocale();
  const { app } = useMessages();

  return (
    <form action={setLocale}>
      <select
        name="locale"
        value={locale}
        aria-label={app.language}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="h-11 rounded-md border border-line bg-white px-2 text-sm text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
      >
        <option value="fr">{names.fr}</option>
        <option value="en">{names.en}</option>
      </select>
    </form>
  );
}
