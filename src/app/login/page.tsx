import Image from "next/image";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage(props: PageProps<"/login">) {
  const { error } = await props.searchParams;

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        username: String(formData.get("username") ?? ""),
        password: String(formData.get("password") ?? ""),
        redirectTo: "/",
      });
    } catch (err) {
      // NEXT_REDIRECT est un throw attendu : ne jamais l'avaler.
      if (err instanceof AuthError) redirect("/login?error=1");
      throw err;
    }
  }

  return (
    <div className="flex min-h-svh flex-col lg:grid lg:grid-cols-2">
      {/* Bandeau mobile */}
      <header className="flex items-center justify-between bg-navy px-4 py-3 lg:hidden">
        <Image
          src="/brand/logo-horizontal-mono-white.svg"
          alt="LİTAN"
          width={110}
          height={32}
          priority
          className="h-7 w-auto"
        />
        <span className="text-xs text-white/60">ESTIN</span>
      </header>

      {/* Panneau de marque */}
      <aside className="hidden flex-col justify-between bg-navy px-12 py-10 lg:flex">
        <Image
          src="/brand/logo-horizontal-mono-white.svg"
          alt="LİTAN"
          width={150}
          height={40}
          priority
          className="h-9 w-auto"
        />
        <div>
          {/* Panneau navy : l'orange y passe AA (≈5:1). Le navy y serait illisible. */}
          <p className="text-sm font-medium uppercase tracking-wide text-orange">
            Plateforme interne
          </p>
          <h2 className="mt-3 text-4xl font-semibold leading-tight text-white">
            Le matériel du labo,
            <br />
            sans friction.
          </h2>
          <div className="mt-6 h-0.5 w-16 bg-orange" />
          <p className="mt-4 max-w-sm text-base text-white/70">
            Inventaire, emprunts, maintenance et journal : un seul endroit pour l&apos;équipe LITAN.
          </p>
        </div>
        <p className="text-xs text-white/60">Laboratoire LİTAN · ESTIN</p>
      </aside>

      {/* Formulaire */}
      <main className="flex flex-1 items-center justify-center bg-white px-4 py-10">
        <div className="w-full max-w-sm">
          <LoginForm action={login} error={Boolean(error)} />
        </div>
      </main>
    </div>
  );
}
