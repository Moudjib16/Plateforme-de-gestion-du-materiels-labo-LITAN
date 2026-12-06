import type { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { can } from "@/lib/rbac";
import { listUsers } from "@/lib/services/users";
import { UserRowActions } from "./user-actions";
import { NewUserDialog } from "./new-user-dialog";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrateur",
  TEAM_LEAD: "Responsable d'équipe",
  MEMBER: "Membre",
  ASSOCIATE: "Membre associé",
  GUEST: "Invité",
};

const ROLE_OPTIONS = (Object.keys(ROLE_LABEL) as Role[]).map((value) => ({
  value,
  label: ROLE_LABEL[value],
}));

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short" });

export default async function UsersPage() {
  const session = await auth();
  if (!session) redirect("/login");
  if (!can(session.user.role, "user:manage")) notFound();

  // ponytail: une page = les 100 premiers comptes ; ajouter des liens de pagination quand le labo dépassera cette taille.
  const { items: users, total } = await listUsers({ page: 1, pageSize: 100, skip: 0, take: 100 });

  return (
    <>
      <PageHeader
        title="Comptes"
        subtitle={`${total} compte${total > 1 ? "s" : ""} · création, rôle et accès.`}
        action={<NewUserDialog roles={ROLE_OPTIONS} />}
      />

      <div className="space-y-6">
        {users.length === 0 ? (
          <EmptyState title="Aucun compte" hint="Créez le premier compte avec le formulaire." />
        ) : (
          <Card className="divide-y divide-line">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="text-sm font-medium text-grey">
                {total} compte{total > 1 ? "s" : ""}
              </h2>
            </div>
            {users.map((user) => {
              const initials = user.fullName
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase())
                .join("");
              return (
                <article
                  key={user.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white"
                    >
                      {initials || "LI"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-navy">{user.fullName}</p>
                      <p className="truncate text-xs text-grey">
                        {user.username} · {user.email}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <Badge tone={user.role === "ADMIN" ? "attention" : "neutral"}>
                          {ROLE_LABEL[user.role]}
                        </Badge>
                        <Badge tone={user.isActive ? "positive" : "neutral"}>
                          {user.isActive ? "Actif" : "Désactivé"}
                        </Badge>
                        <span className="text-xs text-grey">
                          créé le {dateFormat.format(user.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 sm:pl-4">
                    <UserRowActions user={user} roles={ROLE_OPTIONS} />
                  </div>
                </article>
              );
            })}
            {total > users.length ? (
              <p className="px-4 py-3 text-xs text-grey">
                {users.length} comptes affichés sur {total}.
              </p>
            ) : null}
          </Card>
        )}
      </div>
    </>
  );
}
