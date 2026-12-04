import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function Home() {
  const session = await auth();
  if (!session) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-8">
      <h1 className="text-2xl font-semibold">LITAN — Gestion du matériel</h1>
      <p className="mt-2 text-zinc-600">
        Connecté en tant que <strong>{session.user.name}</strong> ({session.user.role}).
      </p>
      <p className="mt-6 text-sm text-zinc-500">
        Squelette prêt : les modules arrivent sprint par sprint (voir docs/ARCHITECTURE.md).
      </p>
    </main>
  );
}
