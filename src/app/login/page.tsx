import Image from "next/image";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";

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
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Image src="/brand/mark.svg" alt="LİTAN" width={56} height={58} priority />
        </div>
        <form action={login} className="mt-6 space-y-4 rounded-2xl border border-line bg-white p-8">
          <div>
            <h1 className="text-xl font-semibold text-navy">Connexion</h1>
            <p className="mt-1 text-sm text-grey">Accédez à la gestion du matériel du laboratoire.</p>
          </div>

          {error ? (
            <p role="alert" className="rounded-md bg-orange/10 px-3 py-2 text-sm text-orange">
              Identifiant ou mot de passe incorrect, ou compte temporairement verrouillé.
            </p>
          ) : null}

          <label className="block text-sm font-medium text-navy">
            Identifiant
            <input
              name="username"
              required
              autoComplete="username"
              className="mt-1 w-full rounded-md border border-line px-3 py-2 text-navy outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
            />
          </label>
          <label className="block text-sm font-medium text-navy">
            Mot de passe
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
              className="mt-1 w-full rounded-md border border-line px-3 py-2 text-navy outline-none focus:border-orange focus:ring-2 focus:ring-orange/20"
            />
          </label>

          <button
            type="submit"
            className="w-full rounded-md bg-orange px-3 py-2 font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange/40"
          >
            Se connecter
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-grey">Laboratoire LITAN · ESTIN</p>
      </div>
    </main>
  );
}
