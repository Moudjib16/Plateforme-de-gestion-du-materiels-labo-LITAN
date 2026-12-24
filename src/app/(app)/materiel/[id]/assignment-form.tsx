"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { EquipmentStatus } from "@prisma/client";
import { controlClass, Field } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import { assignEquipmentSchema } from "@/lib/validation/equipment";

type Props = {
  equipmentId: string;
  status: EquipmentStatus;
  currentUser: { id: string; fullName: string } | null;
  assignedTeam: { id: string; name: string } | null;
  users: { id: string; fullName: string; username: string }[];
  teams: { id: string; name: string }[];
};

type TargetType = "user" | "team";

/**
 * LIT-14 : formulaire d'affectation durable à un membre ou à une équipe, avec
 * retrait explicite. Synchronisé avec le serveur via `router.refresh()`.
 */
export function AssignmentForm({
  equipmentId,
  status,
  currentUser,
  assignedTeam,
  users,
  teams,
}: Props) {
  const router = useRouter();
  const { equipmentAssignment: copy, equipmentDetail } = useMessages();
  const [targetType, setTargetType] = useState<TargetType>(assignedTeam ? "team" : "user");
  const [userId, setUserId] = useState(currentUser?.id ?? "");
  const [teamId, setTeamId] = useState(assignedTeam?.id ?? "");
  const [pending, setPending] = useState<"assign" | "unassign" | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const assignable = status === "AVAILABLE" || status === "ASSIGNED";
  const currentHolderLabel = currentUser
    ? currentUser.fullName
    : assignedTeam
      ? equipmentDetail.teamHolder(assignedTeam.name)
      : copy.unassigned;

  async function submitPayload(
    payload: { userId: string | null; teamId: string | null },
    mode: "assign" | "unassign",
    successMessage: string,
  ) {
    setPending(mode);
    setFieldError(null);
    setFormError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/equipment/${equipmentId}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setNotice(successMessage);
        if (mode === "unassign") {
          setUserId("");
          setTeamId("");
        }
        router.refresh();
        return;
      }

      const body = (await response.json().catch(() => null)) as {
        error?: { message?: string; details?: { field: string; message: string }[] };
      } | null;

      if (response.status === 401) {
        setFormError(copy.sessionExpired);
      } else if (body?.error?.details?.length) {
        setFieldError(body.error.details[0].message);
        setFormError(copy.fixErrors);
      } else {
        setFormError(body?.error?.message ?? copy.unknown);
      }
    } catch {
      setFormError(copy.network);
    } finally {
      setPending(null);
    }
  }

  async function handleAssign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const payload =
      targetType === "user"
        ? { userId: userId || undefined, teamId: null }
        : { userId: null, teamId: teamId || undefined };

    const parsed = assignEquipmentSchema.safeParse(payload);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? copy.fixErrors);
      setFormError(copy.fixErrors);
      return;
    }

    const successMessage =
      targetType === "user"
        ? copy.assignedToUser(
            users.find((u) => u.id === userId)?.fullName ?? currentHolderLabel,
          )
        : copy.assignedToTeam(teams.find((t) => t.id === teamId)?.name ?? currentHolderLabel);

    await submitPayload(
      {
        userId: parsed.data.userId ?? null,
        teamId: parsed.data.teamId ?? null,
      },
      "assign",
      successMessage,
    );
  }

  async function handleUnassign() {
    if (pending) return;
    await submitPayload({ userId: null, teamId: null }, "unassign", copy.unassignedNotice);
  }

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-grey">{copy.currentHolder} :</span>
        <span className="font-medium text-navy">{currentHolderLabel}</span>
      </div>

      {notice ? (
        <p
          role="status"
          className="mt-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {notice}
        </p>
      ) : null}
      {formError ? (
        <p
          role="alert"
          className="mt-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {formError}
        </p>
      ) : null}

      {!assignable ? (
        <p className="mt-4 rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy">
          {copy.unavailable}
        </p>
      ) : (
        <form onSubmit={handleAssign} noValidate className="mt-4 space-y-4">
          <fieldset>
            <legend className="text-base font-medium text-navy">{copy.targetType}</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-white px-3 text-sm font-medium text-navy has-[:checked]:border-orange has-[:checked]:bg-surface">
                <input
                  type="radio"
                  name="assignTargetType"
                  value="user"
                  checked={targetType === "user"}
                  onChange={() => {
                    setTargetType("user");
                    setFieldError(null);
                    setFormError(null);
                  }}
                  className="size-4 accent-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                />
                {copy.targetUser}
              </label>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-line bg-white px-3 text-sm font-medium text-navy has-[:checked]:border-orange has-[:checked]:bg-surface">
                <input
                  type="radio"
                  name="assignTargetType"
                  value="team"
                  checked={targetType === "team"}
                  onChange={() => {
                    setTargetType("team");
                    setFieldError(null);
                    setFormError(null);
                  }}
                  className="size-4 accent-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy"
                />
                {copy.targetTeam}
              </label>
            </div>
          </fieldset>

          {targetType === "user" ? (
            <Field
              name="assignUserId"
              label={copy.userLabel}
              required
              error={fieldError ?? undefined}
              className="sm:max-w-sm"
            >
              {(aria) => (
                <select
                  {...aria}
                  value={userId}
                  onChange={(event) => setUserId(event.target.value)}
                  className={controlClass}
                >
                  <option value="">{copy.chooseUser}</option>
                  {currentUser && !users.some((u) => u.id === currentUser.id) ? (
                    <option value={currentUser.id}>
                      {currentUser.fullName} {copy.disabledUserSuffix}
                    </option>
                  ) : null}
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.fullName} ({user.username})
                    </option>
                  ))}
                </select>
              )}
            </Field>
          ) : teams.length === 0 ? (
            <p className="text-sm text-grey">{copy.noTeam}</p>
          ) : (
            <Field
              name="assignTeamId"
              label={copy.teamLabel}
              required
              error={fieldError ?? undefined}
              className="sm:max-w-sm"
            >
              {(aria) => (
                <select
                  {...aria}
                  value={teamId}
                  onChange={(event) => setTeamId(event.target.value)}
                  className={controlClass}
                >
                  <option value="">{copy.chooseTeam}</option>
                  {assignedTeam && !teams.some((t) => t.id === assignedTeam.id) ? (
                    <option value={assignedTeam.id}>
                      {assignedTeam.name} {copy.archivedTeamSuffix}
                    </option>
                  ) : null}
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending !== null || (targetType === "team" && teams.length === 0)}
              aria-busy={pending === "assign"}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-6 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
            >
              {pending === "assign" ? (
                <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
              ) : null}
              {pending === "assign"
                ? copy.submitting
                : status === "ASSIGNED"
                  ? copy.reassign
                  : copy.submit}
            </button>

            {status === "ASSIGNED" ? (
              <button
                type="button"
                onClick={handleUnassign}
                disabled={pending !== null}
                aria-busy={pending === "unassign"}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
              >
                {pending === "unassign" ? (
                  <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
                ) : null}
                {pending === "unassign" ? copy.unassigning : copy.unassign}
              </button>
            ) : null}
          </div>
        </form>
      )}
    </div>
  );
}
