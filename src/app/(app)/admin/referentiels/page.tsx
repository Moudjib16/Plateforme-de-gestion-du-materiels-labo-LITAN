"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import {
  Card,
  PageHeader,
  buttonClass,
  errorClass,
  hintClass,
  inputClass,
} from "@/components/ui/primitives";

type RefItem = { id: string; name: string; contact?: string | null };

type Resource = {
  key: "categories" | "locations" | "suppliers";
  title: string;
  singular: string;
  hint: string;
  withContact?: boolean;
};

const RESOURCES: Resource[] = [
  { key: "categories", title: "Catégories", singular: "catégorie", hint: "Familles de matériel." },
  { key: "locations", title: "Emplacements", singular: "emplacement", hint: "Où le matériel est rangé." },
  { key: "suppliers", title: "Fournisseurs", singular: "fournisseur", hint: "Contacts d'achat.", withContact: true },
];

const FALLBACK_ERROR = "Impossible de joindre le serveur. Réessayez.";

type ApiErrorBody = { error?: { message?: string; details?: { message: string }[] } };

async function readError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as ApiErrorBody | null;
  const details = body?.error?.details;
  if (details?.length) return details.map((detail) => detail.message).join(" ");
  return body?.error?.message ?? "Une erreur est survenue.";
}

export default function ReferentielsPage() {
  const [items, setItems] = useState<Record<string, RefItem[]>>({
    categories: [],
    locations: [],
    suppliers: [],
  });
  const [isAdmin, setIsAdmin] = useState(false);
  const [active, setActive] = useState<Resource["key"]>("categories");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessionResponse, ...responses] = await Promise.all([
        fetch("/api/auth/session"),
        ...RESOURCES.map((resource) => fetch(`/api/${resource.key}`)),
      ]);
      setLoadError(null);

      const session = (await sessionResponse.json().catch(() => null)) as
        | { user?: { role?: string } }
        | null;
      setIsAdmin(session?.user?.role === "ADMIN");

      if (responses.some((response) => !response.ok)) {
        setLoadError("Impossible de charger les référentiels.");
        return;
      }

      const bodies = (await Promise.all(responses.map((response) => response.json()))) as {
        items?: RefItem[];
      }[];
      const next: Record<string, RefItem[]> = {};
      RESOURCES.forEach((resource, index) => {
        next[resource.key] = bodies[index]?.items ?? [];
      });
      setItems(next);
    } catch {
      setLoadError("Impossible de charger les référentiels.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Chargement initial : les setState arrivent après l'await, pas dans le rendu de l'effet.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  return (
    <>
      <PageHeader
        title="Référentiels"
        subtitle="Catégories, emplacements et fournisseurs utilisés par le catalogue."
      />

      {loadError ? (
        <p role="alert" className="mb-4 rounded-md border-l-4 border-orange bg-orange/10 p-3 text-sm text-navy">
          {loadError}
        </p>
      ) : null}

      {!loading && !isAdmin ? (
        <p className="mb-4 text-sm text-grey">
          Consultation seule : la gestion des référentiels est réservée aux administrateurs.
        </p>
      ) : null}

      {loading ? (
        <p role="status" className="text-sm text-grey">
          Chargement…
        </p>
      ) : (
        <div className="space-y-4">
          <div role="tablist" aria-label="Type de référentiel" className="flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1">
            {RESOURCES.map((resource) => {
              const selected = active === resource.key;
              return (
                <button
                  key={resource.key}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${resource.key}`}
                  onClick={() => setActive(resource.key)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy ${
                    selected ? "bg-orange/10 text-navy" : "text-grey hover:bg-surface hover:text-navy"
                  }`}
                >
                  {resource.title}
                </button>
              );
            })}
          </div>
          {RESOURCES.filter((resource) => resource.key === active).map((resource) => (
            <div key={resource.key} id={`panel-${resource.key}`} role="tabpanel">
              <ReferentialSection
                resource={resource}
                items={items[resource.key] ?? []}
                isAdmin={isAdmin}
                onChanged={load}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function ReferentialSection({
  resource,
  items,
  isAdmin,
  onChanged,
}: {
  resource: Resource;
  items: RefItem[];
  isAdmin: boolean;
  onChanged: () => Promise<void>;
}) {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const fieldId = `${resource.key}-name`;

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Saisissez un nom.");
      return;
    }

    startTransition(async () => {
      try {
        const response = await fetch(`/api/${resource.key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            resource.withContact ? { name: trimmed, contact: contact.trim() || null } : { name: trimmed },
          ),
        });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        setName("");
        setContact("");
        await onChanged();
      } catch {
        setError(FALLBACK_ERROR);
      }
    });
  }

  function remove(id: string) {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/${resource.key}/${id}`, { method: "DELETE" });

        if (!response.ok) {
          setError(await readError(response));
          return;
        }

        setConfirmId(null);
        await onChanged();
      } catch {
        setError(FALLBACK_ERROR);
      }
    });
  }

  return (
    <Card className="p-5">
      <h2 className="text-base font-semibold text-navy">{resource.title}</h2>
      <p className={hintClass}>{resource.hint}</p>

      <form onSubmit={add} noValidate className="mt-4 space-y-2">
        <label htmlFor={fieldId} className="sr-only">
          Nom de la {resource.singular} à ajouter
        </label>
        <input
          id={fieldId}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nom"
          disabled={!isAdmin || isPending}
          className={inputClass}
        />
        {resource.withContact ? (
          <>
            <label htmlFor={`${resource.key}-contact`} className="sr-only">
              Contact du fournisseur
            </label>
            <input
              id={`${resource.key}-contact`}
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="Contact (facultatif)"
              disabled={!isAdmin || isPending}
              className={inputClass}
            />
          </>
        ) : null}
        <button type="submit" disabled={!isAdmin || isPending} className={buttonClass("primary", "w-full")}>
          {isPending ? (
            <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" />
          ) : (
            <Plus size={16} aria-hidden />
          )}
          Ajouter
        </button>
      </form>

      {error ? (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p className="mt-4 border-t border-line pt-3 text-sm text-grey">Aucun élément.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="text-sm text-navy">{item.name}</p>
                {item.contact ? <p className="text-xs text-grey">{item.contact}</p> : null}
              </div>
              {isAdmin ? (
                confirmId === item.id ? (
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      disabled={isPending}
                      className={buttonClass("danger")}
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      disabled={isPending}
                      className={buttonClass("secondary")}
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(item.id)}
                    disabled={isPending}
                    aria-label={`Supprimer ${item.name}`}
                    className={buttonClass("secondary", "shrink-0")}
                  >
                    <Trash2 size={16} aria-hidden />
                  </button>
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
