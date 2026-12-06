"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AUTH_POLICY } from "@/lib/auth-policy";

type Props = {
  action: (formData: FormData) => Promise<void>;
  error?: boolean;
};

// Recette « champ » : bordure grey (6,6:1 sur blanc), anneau navy au focus.
const field =
  "mt-1 h-11 w-full rounded-md border border-grey bg-white px-3 text-base text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white aria-[invalid=true]:border-orange";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <>
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-orange text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white"
      >
        {pending ? (
          <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
        ) : null}
        {pending ? "Connexion…" : "Se connecter"}
      </button>
      {pending ? (
        <p role="status" className="sr-only">
          Connexion en cours.
        </p>
      ) : null}
    </>
  );
}

export function LoginForm({ action, error }: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const username = String(data.get("username") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const next = {
      username: username ? undefined : "Saisissez votre identifiant.",
      password: password ? undefined : "Saisissez votre mot de passe.",
    };
    setFieldErrors(next);

    if (next.username) {
      event.preventDefault();
      usernameRef.current?.focus();
    } else if (next.password) {
      event.preventDefault();
      passwordRef.current?.focus();
    }
  }

  function describedBy(field: "username" | "password") {
    const ids = [fieldErrors[field] ? `${field}-error` : null, error ? "login-error" : null];
    return ids.filter(Boolean).join(" ") || undefined;
  }

  return (
    <form action={action} onSubmit={handleSubmit} noValidate className="space-y-6">
      <div>
        <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
          Accès sécurisé
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-navy">Connexion</h1>
        <p className="mt-2 text-base text-grey">
          Accédez à la gestion du matériel du laboratoire.
        </p>
      </div>

      {error ? (
        <p
          id="login-error"
          role="alert"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          Identifiant ou mot de passe incorrect, ou compte temporairement verrouillé.
        </p>
      ) : null}

      <div className="space-y-4">
        <div>
          <label htmlFor="username" className="block text-base font-medium text-navy">
            Identifiant
          </label>
          <p id="username-hint" className="mt-1 text-xs text-grey">
            L&apos;identifiant de votre compte, pas votre adresse email.
          </p>
          <input
            ref={usernameRef}
            id="username"
            name="username"
            autoComplete="username"
            autoFocus
            aria-invalid={fieldErrors.username ? true : undefined}
            aria-describedby={
              ["username-hint", describedBy("username")].filter(Boolean).join(" ") || undefined
            }
            className={field}
          />
          {fieldErrors.username ? (
            <p id="username-error" className="mt-1 text-sm font-medium text-navy">
              {fieldErrors.username}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="password" className="block text-base font-medium text-navy">
            Mot de passe
          </label>
          <div className="relative">
            <input
              ref={passwordRef}
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={fieldErrors.password ? true : undefined}
              aria-describedby={describedBy("password")}
              className={`${field} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-pressed={showPassword}
              aria-controls="password"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-grey hover:text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-inset"
            >
              {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
          {fieldErrors.password ? (
            <p id="password-error" className="mt-1 text-sm font-medium text-navy">
              {fieldErrors.password}
            </p>
          ) : null}
        </div>
      </div>

      <SubmitButton />

      <dl className="grid grid-cols-2 gap-2 border-t border-line pt-4 text-xs text-grey">
        <div>
          <dt className="font-medium text-navy">Session</dt>
          <dd>{AUTH_POLICY.sessionMinutes} min d&apos;inactivité</dd>
        </div>
        <div>
          <dt className="font-medium text-navy">Verrouillage</dt>
          <dd>
            {AUTH_POLICY.maxAttempts} échecs → {AUTH_POLICY.lockMinutes} min
          </dd>
        </div>
      </dl>
    </form>
  );
}
