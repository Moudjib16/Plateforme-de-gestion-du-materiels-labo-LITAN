"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, resolveLocale, type Locale } from "./config";

export async function setLocale(input: FormData | string): Promise<Locale> {
  const raw = typeof input === "string" ? input : String(input.get("locale") ?? "");
  const locale = resolveLocale(raw);
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  revalidatePath("/", "layout");
  return locale;
}
