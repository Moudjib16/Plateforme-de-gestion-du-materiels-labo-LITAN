import Image from "next/image";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getI18n } from "@/lib/i18n/server";
import { safeCallbackPath } from "@/lib/safe-redirect";
import { LoginForm } from "./login-form";

function allowedOrigins(authUrl: string | undefined, requestOrigin: string | undefined) {
  const origins = new Set<string>();
  if (authUrl) {
    try {
      origins.add(new URL(authUrl).origin);
    } catch {
      // AUTH_URL invalide : l'origine de la requête reste la seule autorisée.
    }
  }
  if (requestOrigin) origins.add(requestOrigin);
  return origins;
}

export default async function LoginPage(props: PageProps<"/login">) {
  const { messages } = await getI18n();
  const { login: copy } = messages;
  const { error, callbackUrl } = await props.searchParams;
  const rawCallback = Array.isArray(callbackUrl) ? callbackUrl[0] : callbackUrl;
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
  const requestOrigin = host ? `${proto}://${host}` : undefined;
  const origins = allowedOrigins(process.env.AUTH_URL, requestOrigin);
  let target = safeCallbackPath(rawCallback, "/");
  if (target === "/" && typeof rawCallback === "string" && rawCallback !== "/") {
    for (const origin of origins) {
      const candidate = safeCallbackPath(rawCallback, "/", origin);
      if (candidate !== "/") {
        target = candidate;
        break;
      }
    }
  }

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        username: String(formData.get("username") ?? ""),
        password: String(formData.get("password") ?? ""),
        redirectTo: target,
      });
    } catch (err) {
      // NEXT_REDIRECT est un throw attendu : ne jamais l'avaler.
      if (err instanceof AuthError) {
        redirect(
          target === "/"
            ? "/login?error=1"
            : `/login?error=1&callbackUrl=${encodeURIComponent(target)}`,
        );
      }
      throw err;
    }
  }

  return (
    <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-2">
      {/* Bandeau mobile */}
      <header className="flex items-center justify-between bg-navy px-4 py-3 lg:hidden">
        <Image
          src="/brand/logo-horizontal-mono-white.svg"
          alt="LİTAN"
          width={110}
          height={32}
          priority
          className="h-7 w-auto"
        />
        <span className="text-xs text-white/60">ESTIN</span>
      </header>

      {/* Panneau de marque */}
      <aside className="hidden flex-col justify-between bg-navy px-12 py-10 lg:flex">
        <Image
          src="/brand/logo-horizontal-mono-white.svg"
          alt="LİTAN"
          width={150}
          height={40}
          priority
          className="h-9 w-auto"
        />
        <div>
          {/* Panneau navy : l'orange y passe AA (≈5:1). Le navy y serait illisible. */}
          <p className="text-sm font-medium uppercase tracking-wide text-orange">
            {copy.heroEyebrow}
          </p>
          <h2 className="mt-3 text-4xl font-semibold leading-tight text-white">
            {copy.heroTitleLine1}
            <br />
            {copy.heroTitleLine2}
          </h2>
          <div className="mt-6 h-0.5 w-16 bg-orange" />
          <p className="mt-4 max-w-sm text-base text-white/70">{copy.heroText}</p>
        </div>
        <p className="text-xs text-white/60">{copy.heroFooter}</p>
      </aside>

      {/* Formulaire */}
      <main className="flex flex-1 items-center justify-center bg-white px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex justify-end">
            <LanguageSwitcher />
          </div>
          <LoginForm action={login} error={Boolean(error)} />
        </div>
      </main>
    </div>
  );
}
