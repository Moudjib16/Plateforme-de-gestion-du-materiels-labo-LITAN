"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { EquipmentStatus } from "@prisma/client";
import { Field as BaseField, controlClass as control } from "@/components/field";
import { useMessages } from "@/lib/i18n/client";
import type { Messages } from "@/lib/i18n/fr";
import type { EquipmentFormOptions } from "@/lib/services/equipment";
import {
  createEquipmentSchema,
  INITIAL_STATUSES,
  updateEquipmentSchema,
} from "@/lib/validation/equipment";

type FieldName = keyof Messages["equipmentFields"];
type FieldErrors = Partial<Record<FieldName, string>>;

/** Libellé tiré de `equipmentFields` (ordre du cahier des charges, §3.1). */
function Field(props: Omit<React.ComponentProps<typeof BaseField<FieldName>>, "label">) {
  const { equipmentFields } = useMessages();
  return <BaseField {...props} label={equipmentFields[props.name]} />;
}

// Ordre du cahier des charges (§3.1) : sert aussi à placer le focus sur la première erreur.
const FIELD_ORDER: FieldName[] = [
  "designation",
  "reference",
  "categoryId",
  "supplierId",
  "acquisitionDate",
  "locationId",
  "status",
  "currentUserId",
  "notes",
];

function toFieldErrors(issues: readonly { field: string; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = issue.field as FieldName;
    if (FIELD_ORDER.includes(field) && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

export type EditableEquipment = {
  id: string;
  designation: string;
  reference: string;
  categoryId: string;
  categoryName: string;
  supplierId: string | null;
  supplierName: string | null;
  acquisitionDate: string | null;
  locationId: string | null;
  locationName: string | null;
  status: EquipmentStatus;
  currentUserId: string | null;
  currentUserName: string | null;
  assignedTeamId: string | null;
  assignedTeamName: string | null;
  notes: string | null;
};

type Props = {
  options: EquipmentFormOptions;
  equipment?: EditableEquipment;
  cancelHref: string;
};

/**
 * LIT-04/LIT-05 : même formulaire pour créer et modifier. En modification, seuls
 * les champs réellement changés sont envoyés (PATCH partiel) ; le statut et le
 * détenteur d'un matériel prêté restent gérés par l'emprunt.
 */
export function EquipmentForm({ options, equipment, cancelHref }: Props) {
  const router = useRouter();
  const { equipmentDetail, equipmentForm, equipmentStatusLabels } = useMessages();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const teamAssigned = Boolean(equipment?.assignedTeamId);
  const statusLocked = equipment?.status === "LOANED" || teamAssigned;
  const initial = equipment
    ? {
        designation: equipment.designation,
        reference: equipment.reference,
        categoryId: equipment.categoryId,
        supplierId: equipment.supplierId ?? "",
        acquisitionDate: equipment.acquisitionDate ?? "",
        locationId: equipment.locationId ?? "",
        status: equipment.status,
        currentUserId: equipment.currentUserId ?? "",
        notes: equipment.notes ?? "",
      }
    : null;

  function showErrors(next: FieldErrors, message: string) {
    setErrors(next);
    setFormError(message);
    const firstInvalid = FIELD_ORDER.find((field) => next[field]);
    if (firstInvalid) formRef.current?.querySelector<HTMLElement>(`#${firstInvalid}`)?.focus();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const values: Record<string, unknown> = Object.fromEntries(new FormData(event.currentTarget));

    // PATCH partiel : on n'envoie que les champs modifiés. Une catégorie
    // archivée ailleurs ne doit pas bloquer la modification des notes.
    if (initial) {
      if (statusLocked) {
        delete values.status;
        delete values.currentUserId;
      }
      for (const [key, value] of Object.entries(initial)) {
        if (key === "status" && statusLocked) continue;
        if (key === "currentUserId" && statusLocked) continue;
        if (String(values[key] ?? "") === String(value ?? "")) delete values[key];
      }
    }

    const schema = equipment ? updateEquipmentSchema : createEquipmentSchema;
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => ({
        field: String(i.path[0]),
        message: i.message,
      }));
      showErrors(toFieldErrors(issues), equipmentForm.fixErrors);
      return;
    }

    setPending(true);
    setErrors({});
    setFormError(null);
    try {
      const response = await fetch(equipment ? `/api/equipment/${equipment.id}` : "/api/equipment", {
        method: equipment ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (response.ok) {
        if (equipment) {
          router.push(`/materiel/${equipment.id}`);
          router.refresh();
        } else {
          const created = (await response.json()) as { id: string };
          router.push(`/catalogue?nouveau=${encodeURIComponent(created.id)}`);
        }
        return;
      }

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string; details?: { field: string; message: string }[] };
      } | null;

      if (response.status === 401) {
        setFormError(equipmentForm.sessionExpired);
      } else if (payload?.error?.details?.length) {
        showErrors(toFieldErrors(payload.error.details), equipmentForm.fixErrors);
      } else {
        setFormError(payload?.error?.message ?? equipmentForm.unknown);
      }
    } catch {
      setFormError(equipmentForm.network);
    }
    setPending(false);
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
      {formError ? (
        <p
          role="alert"
          className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-base text-navy"
        >
          {formError}
        </p>
      ) : null}

      <fieldset className="rounded-xl border border-line bg-white p-5">
        <legend className="float-left mb-4 w-full text-base font-semibold text-navy">
          {equipmentForm.identification}
        </legend>
        <div className="clear-both grid gap-4 sm:grid-cols-2">
          <Field name="designation" required error={errors.designation}>
            {(aria) => (
              <input
                {...aria}
                defaultValue={equipment?.designation ?? ""}
                maxLength={255}
                className={control}
              />
            )}
          </Field>
          <Field
            name="reference"
            required
            hint={equipmentForm.referenceHint}
            error={errors.reference}
          >
            {(aria) => (
              <input
                {...aria}
                defaultValue={equipment?.reference ?? ""}
                maxLength={64}
                autoCapitalize="characters"
                spellCheck={false}
                className={`${control} font-mono uppercase`}
              />
            )}
          </Field>
          <Field name="categoryId" required error={errors.categoryId}>
            {(aria) => (
              <select {...aria} defaultValue={equipment?.categoryId ?? ""} className={control}>
                <option value="">{equipmentForm.choose}</option>
                {equipment && !options.categories.some((row) => row.id === equipment.categoryId) ? (
                  <option value={equipment.categoryId}>
                    {equipment.categoryName} {equipmentForm.archivedSuffix}
                  </option>
                ) : null}
                {options.categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="supplierId" error={errors.supplierId}>
            {(aria) => (
              <select {...aria} defaultValue={equipment?.supplierId ?? ""} className={control}>
                <option value="">{equipmentForm.notSet}</option>
                {equipment?.supplierId &&
                !options.suppliers.some((row) => row.id === equipment.supplierId) ? (
                  <option value={equipment.supplierId}>
                    {equipment.supplierName} {equipmentForm.archivedSuffix}
                  </option>
                ) : null}
                {options.suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-line bg-white p-5">
        <legend className="float-left mb-4 w-full text-base font-semibold text-navy">
          {equipmentForm.acquisition}
        </legend>
        <div className="clear-both grid gap-4 sm:grid-cols-3">
          <Field name="acquisitionDate" error={errors.acquisitionDate}>
            {(aria) => (
              <input
                {...aria}
                type="date"
                defaultValue={equipment?.acquisitionDate ?? ""}
                className={control}
              />
            )}
          </Field>
          <Field name="locationId" error={errors.locationId}>
            {(aria) => (
              <select {...aria} defaultValue={equipment?.locationId ?? ""} className={control}>
                <option value="">{equipmentForm.notSet}</option>
                {equipment?.locationId &&
                !options.locations.some((row) => row.id === equipment.locationId) ? (
                  <option value={equipment.locationId}>
                    {equipment.locationName} {equipmentForm.archivedSuffix}
                  </option>
                ) : null}
                {options.locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field name="status" required={!statusLocked} error={errors.status}>
            {(aria) =>
              statusLocked && equipment ? (
                <div className="mt-1 flex h-11 items-center rounded-md border border-line bg-surface px-3 text-base text-grey">
                  {equipmentStatusLabels[equipment.status]}
                </div>
              ) : (
                <select {...aria} defaultValue={equipment?.status ?? "AVAILABLE"} className={control}>
                  {INITIAL_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {equipmentStatusLabels[status]}
                    </option>
                  ))}
                </select>
              )
            }
          </Field>
        </div>
        {statusLocked ? (
          <p className="mt-3 text-sm text-grey">
            {teamAssigned ? equipmentForm.teamAssignedHint : equipmentForm.loanLockedHint}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="rounded-xl border border-line bg-white p-5">
        <legend className="float-left mb-4 w-full text-base font-semibold text-navy">
          {equipmentForm.assignment}
        </legend>
        <div className="clear-both grid gap-4">
          <Field
            name="currentUserId"
            hint={equipmentForm.currentUserHint}
            error={errors.currentUserId}
            className="sm:max-w-sm"
          >
            {(aria) =>
              statusLocked && equipment ? (
                <div className="mt-1 flex h-11 items-center rounded-md border border-line bg-surface px-3 text-base text-grey">
                  {equipment.currentUserName ??
                    (equipment.assignedTeamName
                      ? equipmentDetail.teamHolder(equipment.assignedTeamName)
                      : equipmentForm.nobody)}
                </div>
              ) : (
                <select {...aria} defaultValue={equipment?.currentUserId ?? ""} className={control}>
                  <option value="">{equipmentForm.nobody}</option>
                  {equipment?.currentUserId &&
                  !options.users.some((row) => row.id === equipment.currentUserId) ? (
                    <option value={equipment.currentUserId}>
                      {equipment.currentUserName} {equipmentForm.disabledUserSuffix}
                    </option>
                  ) : null}
                  {options.users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.fullName} ({user.username})
                    </option>
                  ))}
                </select>
              )
            }
          </Field>
          <Field name="notes" hint={equipmentForm.notesHint} error={errors.notes}>
            {(aria) => (
              <textarea
                {...aria}
                rows={3}
                maxLength={2000}
                defaultValue={equipment?.notes ?? ""}
                className={`${control} h-auto py-2`}
              />
            )}
          </Field>
        </div>
      </fieldset>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={cancelHref}
          className="inline-flex h-11 items-center justify-center rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {equipmentForm.cancel}
        </Link>
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-orange px-6 text-base font-medium text-navy transition-opacity hover:opacity-90 disabled:cursor-progress disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white"
        >
          {pending ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          {pending
            ? equipment
              ? equipmentForm.saving
              : equipmentForm.submitting
            : equipment
              ? equipmentForm.save
              : equipmentForm.submit}
        </button>
      </div>
    </form>
  );
}
