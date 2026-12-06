import type { Role } from "@prisma/client";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  rowClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/ui/primitives";
import { can } from "@/lib/rbac";
import { listUsers } from "@/lib/services/users";
import { CreateUserForm, UserRowActions } from "./user-actions";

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
      />

      <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-navy">Nouveau compte</h2>
          <p className="mt-1 text-sm text-grey">Le compte est actif dès sa création.</p>
          <div className="mt-4">
            <CreateUserForm roles={ROLE_OPTIONS} />
          </div>
        </Card>

        {users.length === 0 ? (
          <EmptyState title="Aucun compte" hint="Créez le premier compte avec le formulaire." />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-hidden">
              <table className={`${tableClass} table-fixed`}>
                <caption className="sr-only">Liste des comptes</caption>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>
                      Identifiant
                    </th>
                    <th scope="col" className={thClass}>
                      Nom
                    </th>
                    <th scope="col" className={`${thClass} hidden md:table-cell`}>
                      Email
                    </th>
                    <th scope="col" className={thClass}>
                      Rôle
                    </th>
                    <th scope="col" className={thClass}>
                      État
                    </th>
                    <th scope="col" className={`${thClass} hidden lg:table-cell`}>
                      Créé le
                    </th>
                    <th scope="col" className={thClass}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className={rowClass}>
                      <td className={`${tdClass} truncate font-mono`}>{user.username}</td>
                      <td className={tdClass}>{user.fullName}</td>
                      <td className={`${tdClass} hidden truncate text-grey md:table-cell`}>{user.email}</td>
                      <td className={tdClass}>
                        <Badge tone={user.role === "ADMIN" ? "attention" : "neutral"}>
                          {ROLE_LABEL[user.role]}
                        </Badge>
                      </td>
                      <td className={tdClass}>
                        <Badge tone={user.isActive ? "positive" : "neutral"}>
                          {user.isActive ? "Actif" : "Désactivé"}
                        </Badge>
                      </td>
                      <td className={`${tdClass} hidden whitespace-nowrap lg:table-cell`}>
                        <time dateTime={user.createdAt.toISOString()}>
                          {dateFormat.format(user.createdAt)}
                        </time>
                      </td>
                      <td className={tdClass}>
                        <UserRowActions user={user} roles={ROLE_OPTIONS} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {total > users.length ? (
              <p className="border-t border-line px-3 py-2 text-xs text-grey">
                {users.length} comptes affichés sur {total}.
              </p>
            ) : null}
          </Card>
        )}
      </div>
    </>
  );
}
