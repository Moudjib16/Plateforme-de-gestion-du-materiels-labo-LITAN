"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLocale } from "@/lib/i18n/actions";
import { useLocale, useMessages } from "@/lib/i18n/client";
import { resolveLocale, type Locale } from "@/lib/i18n/config";

const names = { fr: "Français", en: "English" } as const;

/** LIT-26 : bascule français / anglais persistée dans le cookie `locale`. */
export function LanguageSwitcher() {
  const router = useRouter();
  const locale = useLocale();
  const { app } = useMessages();
  const [isPending, startTransition] = useTransition();
  const [pendingLocale, setPendingLocale] = useState<Locale | null>(null);

  const displayed = isPending && pendingLocale ? pendingLocale : locale;

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = resolveLocale(event.currentTarget.value);
    if (next === locale) return;
    setPendingLocale(next);
    startTransition(async () => {
      await setLocale(next);
      router.refresh();
    });
  }

  return (
    <select
      name="locale"
      value={displayed}
      disabled={isPending}
      aria-busy={isPending}
      aria-label={app.language}
      onChange={handleChange}
      className="h-11 rounded-md border border-line bg-white px-2 text-sm text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy disabled:opacity-60"
    >
      <option value="fr">{names.fr}</option>
      <option value="en">{names.en}</option>
    </select>
  );
}
