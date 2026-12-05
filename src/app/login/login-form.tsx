"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

type Props = {
  action: (formData: FormData) => Promise<void>;
  error?: boolean;
};

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-md bg-orange px-3 py-2 font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/40"
    >
      {pending ? "Connexion…" : "Se connecter"}
    </button>
  );
}

export function LoginForm({ action, error }: Props) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="mt-6 space-y-4 rounded-2xl border border-line bg-white p-8">
      <div>
        <h1 className="text-xl font-semibold text-navy">Connexion</h1>
        <p className="mt-1 text-sm text-grey">Accédez à la gestion du matériel du laboratoire.</p>
      </div>

      {error ? (
        <p role="alert" className="rounded-md bg-orange/10 px-3 py-2 text-sm text-orange">
          Identifiant ou mot de passe incorrect, ou compte temporairement verrouillé.
        </p>
      ) : null}

      <label className="block text-sm font-medium text-navy">
        Identifiant
        <input
          name="username"
          required
          autoComplete="username"
          autoFocus
          className="mt-1 w-full rounded-md border border-line px-3 py-2 text-navy outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
        />
      </label>

      <label className="block text-sm font-medium text-navy">
        Mot de passe
        <span className="relative mt-1 block">
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
            className="w-full rounded-md border border-line px-3 py-2 pr-20 text-navy outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-grey hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/40"
            aria-pressed={showPassword}
          >
            {showPassword ? "Masquer" : "Afficher"}
          </button>
        </span>
      </label>

      <SubmitButton />
    </form>
  );
}
