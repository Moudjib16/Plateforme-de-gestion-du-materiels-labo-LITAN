import { auth } from "@/auth";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { listReferentials } from "@/lib/services/referentials";
import { ReferentialManager } from "./referential-manager";

/** LIT-06 : les listes du formulaire matériel, réservées à l'administrateur. */
export default async function ReferentialsPage() {
  const session = await auth();
  const { messages } = await getI18n();
  const { app, referentials } = messages;

  // Confort d'affichage : la seule vérité est le 403 des routes /api/categories, etc.
  if (!can(session?.user.role, "equipment:write")) {
    return (
      <div role="alert" className="rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy">
        <p className="font-semibold">{app.accessDenied}</p>
        <p className="mt-1">{app.accessDeniedText}</p>
      </div>
    );
  }

  const [categories, locations, suppliers] = await Promise.all([
    listReferentials("category"),
    listReferentials("location"),
    listReferentials("supplier"),
  ]);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <div>
        <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
          {referentials.eyebrow}
        </p>
        <h1 className="mt-1 text-3xl font-semibold text-navy">{referentials.title}</h1>
        <p className="mt-1 text-grey">{referentials.subtitle}</p>
      </div>

      <ReferentialManager segment="categories" label={referentials.categories} rows={categories} />
      <ReferentialManager segment="locations" label={referentials.locations} rows={locations} />
      <ReferentialManager segment="suppliers" label={referentials.suppliers} rows={suppliers} />
    </div>
  );
}
