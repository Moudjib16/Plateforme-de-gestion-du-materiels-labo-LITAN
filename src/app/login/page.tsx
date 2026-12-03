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
    <main className="flex flex-1 items-center justify-center px-4">
      <form action={login} className="w-full max-w-sm space-y-4 rounded-xl border p-8">
        <h1 className="text-2xl font-semibold">Connexion — LITAN</h1>
        {error ? (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            Identifiant ou mot de passe incorrect, ou compte temporairement verrouillé.
          </p>
        ) : null}
        <label className="block text-sm">
          Identifiant
          <input
            name="username"
            required
            autoComplete="username"
            className="mt-1 w-full rounded-md border px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Mot de passe
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className="mt-1 w-full rounded-md border px-3 py-2"
          />
        </label>
        <button type="submit" className="w-full rounded-md bg-black px-3 py-2 text-white">
          Se connecter
        </button>
      </form>
    </main>
  );
}
