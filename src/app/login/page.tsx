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
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="flex justify-center">
          <Image src="/brand/mark.svg" alt="LİTAN" width={56} height={58} priority />
        </div>
        <LoginForm action={login} error={Boolean(error)} />
        <p className="mt-4 text-center text-xs text-grey">Laboratoire LITAN · ESTIN</p>
      </div>
    </main>
  );
}
