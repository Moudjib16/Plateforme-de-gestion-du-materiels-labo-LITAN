"use client";

import { toast } from "sonner";
import { Select } from "@/components/ui/select";
import { ConfirmButton } from "@/components/ui/confirm-button";
import type { Role } from "@prisma/client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  buttonClass,
  errorClass,
  hintClass,
  inputClass,
  labelClass,
} from "@/components/ui/primitives";

export type RoleOption = { value: Role; label: string };

type ErrorBody = { error?: { message?: string; details?: { message: string }[] } };

const FALLBACK_ERROR = "Impossible de joindre le serveur. Réessayez.";

/** Message français de l'enveloppe JSON (docs/API-CONVENTIONS.md). */
async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ErrorBody | null;
  const details = body?.error?.details;
  if (details?.length) return details.map((detail) => detail.message).join(" ");
  return body?.error?.message ?? "Une erreur est survenue.";
}

export function CreateUserForm({ roles, onDone }: { roles: RoleOption[]; onDone?: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(null);

    startTransition(async () => {
      try {
        const response = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: String(data.get("username") ?? ""),
            fullName: String(data.get("fullName") ?? ""),
            email: String(data.get("email") ?? ""),
            password: String(data.get("password") ?? ""),
            role: String(data.get("role") ?? "MEMBER"),
          }),
        });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        form.reset();
        toast.success("C'est enregistré.");
        onDone?.();
        router.refresh();
      } catch {
        setError(FALLBACK_ERROR);
        toast.error(FALLBACK_ERROR);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="create-username" className={labelClass}>
          Identifiant
        </label>
        <input
          id="create-username"
          name="username"
          required
          autoComplete="off"
          aria-describedby="create-username-hint"
          className={`mt-1 ${inputClass}`}
        />
        <p id="create-username-hint" className={hintClass}>
          Lettres, chiffres, point, tiret et underscore.
        </p>
      </div>

      <div>
        <label htmlFor="create-fullname" className={labelClass}>
          Nom complet
        </label>
        <input
          id="create-fullname"
          name="fullName"
          required
          autoComplete="name"
          className={`mt-1 ${inputClass}`}
        />
      </div>

      <div>
        <label htmlFor="create-email" className={labelClass}>
          Email
        </label>
        <input
          id="create-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          className={`mt-1 ${inputClass}`}
        />
      </div>

      <div>
        <label htmlFor="create-password" className={labelClass}>
          Mot de passe
        </label>
        <input
          id="create-password"
          name="password"
          type="password"
          required
          autoComplete="new-password"
          aria-describedby="create-password-hint"
          className={`mt-1 ${inputClass}`}
        />
        <p id="create-password-hint" className={hintClass}>
          8 caractères minimum. À communiquer au titulaire du compte.
        </p>
      </div>

      <div>
        <label htmlFor="create-role" className={labelClass}>
          Rôle
        </label>
        <div className="mt-1">
          <Select id="create-role" name="role" options={roles} defaultValue="MEMBER" />
        </div>
      </div>

      {error ? (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={isPending} className={buttonClass("primary", "w-full")}>
        {isPending ? "Création…" : "Créer le compte"}
      </button>
    </form>
  );
}

export function UserRowActions({
  user,
  roles,
}: {
  user: { id: string; username: string; role: Role; isActive: boolean };
  roles: RoleOption[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const roleId = `role-${user.id}`;

  function patch(payload: { isActive?: boolean; role?: Role }) {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/users/${user.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        toast.success("C'est enregistré.");
        router.refresh();
      } catch {
        setError(FALLBACK_ERROR);
        toast.error(FALLBACK_ERROR);
      }
    });
  }

  return (
    <div className="flex min-w-52 flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={roleId} className="sr-only">
          Rôle de {user.username}
        </label>
        <Select
          id={roleId}
          name={`role-${user.id}`}
          options={roles}
          value={user.role}
          disabled={isPending}
          onValueChange={(value) => patch({ role: value as Role })}
        />
        <ConfirmButton
          label={user.isActive ? "Désactiver" : "Activer"}
          title={`${user.isActive ? "Désactiver" : "Activer"} le compte de ${user.username} ?`}
          description={
            user.isActive
              ? "Le compte ne pourra plus se connecter tant qu'il reste désactivé."
              : "Le compte pourra à nouveau se connecter."
          }
          confirmLabel={user.isActive ? "Désactiver" : "Activer"}
          variant={user.isActive ? "danger" : "secondary"}
          disabled={isPending}
          onConfirm={() => patch({ isActive: !user.isActive })}
        />
      </div>
      {isPending ? (
        <p role="status" className="text-xs text-grey">
          Mise à jour…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
