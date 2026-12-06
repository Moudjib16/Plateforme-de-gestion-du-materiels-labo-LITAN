"use client";

import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import {
  buttonClass,
  errorClass,
  hintClass,
  inputClass,
  labelClass,
} from "@/components/ui/primitives";
import { Select } from "@/components/ui/select";

type Option = { id: string; name: string };

export type EquipmentValues = {
  id: string;
  reference: string;
  designation: string;
  categoryId: string;
  supplierId: string | null;
  locationId: string | null;
  acquisitionDate: string | null;
  notes: string | null;
};

type Props = {
  mode: "create" | "edit";
  categories: Option[];
  locations: Option[];
  suppliers: Option[];
  equipment?: EquipmentValues;
};

type ApiErrorBody = {
  error?: { message?: string; details?: { field: string; message: string }[] };
};

const FALLBACK_ERROR = "Impossible de joindre le serveur. Réessayez.";

// Même recette que `inputClass`, sans la hauteur fixe du champ simple.
const textareaClass =
  "w-full rounded-md border border-grey bg-white px-3 py-2 text-base text-navy placeholder:text-grey focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white aria-[invalid=true]:border-orange";

async function readApiError(response: Response) {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  const fields: Record<string, string> = {};
  for (const detail of body?.error?.details ?? []) {
    if (detail.field) fields[detail.field] = detail.message;
  }
  return { message: body?.error?.message ?? "Une erreur est survenue.", fields };
}

export function EquipmentForm({ mode, categories, locations, suppliers, equipment }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isEdit = mode === "edit";

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    const reference = String(data.get("reference") ?? "").trim();
    const designation = String(data.get("designation") ?? "").trim();
    const categoryId = String(data.get("categoryId") ?? "");
    const supplierId = String(data.get("supplierId") ?? "");
    const locationId = String(data.get("locationId") ?? "");
    const acquisitionDate = String(data.get("acquisitionDate") ?? "");
    const notes = String(data.get("notes") ?? "").trim();

    const next: Record<string, string> = {};
    if (!reference) next.reference = "Saisissez la référence.";
    if (!designation) next.designation = "Saisissez la désignation.";
    if (!categoryId) next.categoryId = "Choisissez une catégorie.";

    setErrors(next);
    setGeneralError(null);
    setSuccess(false);

    const firstInvalid = Object.keys(next)[0];
    if (firstInvalid) {
      (form.elements.namedItem(firstInvalid) as HTMLElement | null)?.focus();
      return;
    }

    const payload = {
      reference,
      designation,
      categoryId,
      supplierId: supplierId || null,
      locationId: locationId || null,
      acquisitionDate: acquisitionDate || null,
      notes: notes || null,
    };

    startTransition(async () => {
      try {
        const response = await fetch(
          isEdit && equipment ? `/api/equipment/${equipment.id}` : "/api/equipment",
          {
            method: isEdit ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );

        if (!response.ok) {
          const apiError = await readApiError(response);
          setErrors(apiError.fields);
          setGeneralError(apiError.message);
          return;
        }

        if (isEdit) {
          setSuccess(true);
          toast.success("C'est enregistré.");
        router.refresh();
        } else {
          const created = (await response.json()) as { id: string };
          router.push(`/materiel/${created.id}`);
        }
      } catch {
        setGeneralError(FALLBACK_ERROR);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="equipment-reference" className={labelClass}>
            Référence
          </label>
          <input
            id="equipment-reference"
            name="reference"
            required
            defaultValue={equipment?.reference ?? ""}
            autoComplete="off"
            aria-invalid={errors.reference ? true : undefined}
            aria-describedby={errors.reference ? "equipment-reference-error" : undefined}
            className={`mt-1 font-mono uppercase ${inputClass}`}
          />
          {errors.reference ? (
            <p id="equipment-reference-error" className={errorClass}>
              {errors.reference}
            </p>
          ) : (
            <p className={hintClass}>Convertie en majuscules, unique.</p>
          )}
        </div>

        <div>
          <label htmlFor="equipment-designation" className={labelClass}>
            Désignation
          </label>
          <input
            id="equipment-designation"
            name="designation"
            required
            defaultValue={equipment?.designation ?? ""}
            aria-invalid={errors.designation ? true : undefined}
            aria-describedby={errors.designation ? "equipment-designation-error" : undefined}
            className={`mt-1 ${inputClass}`}
          />
          {errors.designation ? (
            <p id="equipment-designation-error" className={errorClass}>
              {errors.designation}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="equipment-category" className={labelClass}>
            Catégorie
          </label>
          <div className="mt-1">
            <Select
              id="equipment-category"
              name="categoryId"
              options={categories.map((category) => ({ value: category.id, label: category.name }))}
              defaultValue={equipment?.categoryId ?? ""}
              placeholder="Choisir une catégorie"
              invalid={Boolean(errors.categoryId)}
              describedBy={
                errors.categoryId ? "equipment-category-error" : "equipment-category-hint"
              }
            />
          </div>
          {errors.categoryId ? (
            <p id="equipment-category-error" className={errorClass}>
              {errors.categoryId}
            </p>
          ) : (
            <p id="equipment-category-hint" className={hintClass}>
              Ajoutez des catégories dans les référentiels si la liste est vide.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="equipment-supplier" className={labelClass}>
            Fournisseur <span className="font-normal text-grey">(facultatif)</span>
          </label>
          <div className="mt-1">
            <Select
              id="equipment-supplier"
              name="supplierId"
              options={suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))}
              defaultValue={equipment?.supplierId ?? ""}
              placeholder="Aucun fournisseur"
              invalid={Boolean(errors.supplierId)}
              describedBy={errors.supplierId ? "equipment-supplier-error" : undefined}
            />
          </div>
          {errors.supplierId ? (
            <p id="equipment-supplier-error" className={errorClass}>
              {errors.supplierId}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="equipment-location" className={labelClass}>
            Emplacement <span className="font-normal text-grey">(facultatif)</span>
          </label>
          <div className="mt-1">
            <Select
              id="equipment-location"
              name="locationId"
              options={locations.map((location) => ({ value: location.id, label: location.name }))}
              defaultValue={equipment?.locationId ?? ""}
              placeholder="Aucun emplacement"
              invalid={Boolean(errors.locationId)}
              describedBy={errors.locationId ? "equipment-location-error" : undefined}
            />
          </div>
          {errors.locationId ? (
            <p id="equipment-location-error" className={errorClass}>
              {errors.locationId}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="equipment-acquisition" className={labelClass}>
            Date d&apos;acquisition <span className="font-normal text-grey">(facultatif)</span>
          </label>
          <input
            id="equipment-acquisition"
            name="acquisitionDate"
            type="date"
            defaultValue={equipment?.acquisitionDate ?? ""}
            aria-invalid={errors.acquisitionDate ? true : undefined}
            aria-describedby={errors.acquisitionDate ? "equipment-acquisition-error" : undefined}
            className={`mt-1 ${inputClass}`}
          />
          {errors.acquisitionDate ? (
            <p id="equipment-acquisition-error" className={errorClass}>
              {errors.acquisitionDate}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="equipment-notes" className={labelClass}>
          Notes <span className="font-normal text-grey">(facultatif)</span>
        </label>
        <textarea
          id="equipment-notes"
          name="notes"
          rows={3}
          defaultValue={equipment?.notes ?? ""}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={errors.notes ? "equipment-notes-error" : undefined}
          className={`mt-1 ${textareaClass}`}
        />
        {errors.notes ? (
          <p id="equipment-notes-error" className={errorClass}>
            {errors.notes}
          </p>
        ) : null}
      </div>

      {generalError ? (
        <p role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
          {generalError}
        </p>
      ) : null}

      {success ? (
        <p role="status" className="text-sm font-medium text-navy">
          Modifications enregistrées.
        </p>
      ) : null}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={isPending} className={buttonClass("primary")}>
          {isPending ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : null}
          {isPending ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer le matériel"}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => router.back()}
          className={buttonClass("secondary")}
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
