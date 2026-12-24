"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { Role } from "@prisma/client";
import { Field as BaseField, controlClass as control } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/fr";
import { createUserSchema, ROLES, updateUserSchema } from "@/lib/validation/user";

type FieldName = keyof Messages["userFields"];
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_ORDER: FieldName[] = [
  "username",
  "fullName",
  "email",
  "password",
  "role",
  "teamId",
];

function Field(props: Omit<React.ComponentProps<typeof BaseField<FieldName>>, "label">) {
  const { userFields } = useMessages();
  return <BaseField {...props} label={userFields[props.name]} />;
}

function toFieldErrors(issues: readonly { field: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.field as FieldName;
    if (FIELD_ORDER.includes(field) && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export type EditedAccount = {
  id: string;
  username: string;
  fullName: string;
  email: string;
  role: Role;
  teamId: string | null;
};

type Props = {
  teams: { id: string; name: string }[];
  /** Absent : création. Présent : modification de ce compte. */
  account?: EditedAccount;
};

export function AccountForm({ teams, account }: Props) {
  const router = useRouter();
  const { accounts, roleLabels } = useMessages();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const editing = Boolean(account);

  function showErrors(next: FieldErrors, message: string) {
    setErrors(next);
    setFormError(message);
    const firstInvalid = FIELD_ORDER.find((field) => next[field]);
    if (firstInvalid) formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = (editing ? updateUserSchema : createUserSchema).safeParse(values);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        field: String(i.path[0]),
        message: i.message,
      }));
      showErrors(toFieldErrors(issues), accounts.fixErrors);
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      const response = await fetch(account ? `/api/users/${account.id}` : "/api/users", {
        method: account ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (response.ok) {
        const saved = (await response.json()) as { id: string };
        const param = account ? "modifie" : "nouveau";
        router.push(`/comptes?${param}=${encodeURIComponent(saved.id)}`);
        router.refresh();
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string; details?: { field: string; message: string }[] };
      } | null;

      if (response.status === 401) {
        setFormError(accounts.sessionExpired);
      } else if (payload?.error?.details?.length) {
        showErrors(toFieldErrors(payload.error.details), accounts.fixErrors);
      } else {
        setFormError(payload?.error?.message ?? accounts.unknown);
      }
    } catch {
      setFormError(accounts.network);
    }
    setPending(false);
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      {formError ? (
        <p
          role="alert"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          name="username"
          required={!editing}
          hint={editing ? undefined : accounts.usernameHint}
          error={errors.username}
        >
          {(aria) =>
            account ? (
              // Lecture seule : hors du formulaire envoyé, l'identifiant ne change pas.
              <input
                id={aria.id}
                value={account.username}
                disabled
                className={`${control} font-mono`}
              />
            ) : (
              <input
                {...aria}
                maxLength={32}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="i.foudi"
                className={`${control} font-mono lowercase`}
              />
            )
          }
        </Field>
        <Field name="fullName" required error={errors.fullName}>
          {(aria) => (
            <input
              {...aria}
              maxLength={120}
              autoComplete="off"
              defaultValue={account?.fullName}
              className={control}
            />
          )}
        </Field>
        <Field name="email" required error={errors.email}>
          {(aria) => (
            <input
              {...aria}
              type="email"
              maxLength={255}
              autoComplete="off"
              spellCheck={false}
              placeholder="prenom.nom@estin.dz"
              defaultValue={account?.email}
              className={control}
            />
          )}
        </Field>
        <Field
          name="password"
          required={!editing}
          hint={editing ? accounts.passwordEditHint : accounts.passwordHint}
          error={errors.password}
        >
          {(aria) => (
            <input
              {...aria}
              type="password"
              maxLength={72}
              autoComplete="new-password"
              className={control}
            />
          )}
        </Field>
        <Field name="role" required error={errors.role}>
          {(aria) => (
            <select {...aria} defaultValue={account?.role ?? "MEMBER"} className={control}>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field name="teamId" error={errors.teamId}>
          {(aria) => (
            <select {...aria} defaultValue={account?.teamId ?? ""} className={control}>
              <option value="">{accounts.noTeam}</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {editing ? (
          <Link
            href="/comptes"
            className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
          >
            {accounts.cancel}
          </Link>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-6 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white"
        >
          {pending ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          {editing
            ? pending
              ? accounts.saving
              : accounts.save
            : pending
              ? accounts.creating
              : accounts.create}
        </button>
      </div>
    </form>
  );
}
