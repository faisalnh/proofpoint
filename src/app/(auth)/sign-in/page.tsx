import { SignInCard } from "@/components/auth/sign-in-card";
import { CredentialsCard } from "@/components/auth/credentials-card";
import { signIn } from "@/auth";

type ActionState = { error?: string };

export default async function SignInPage() {
  async function handleCredentials(
    _prevState: ActionState | undefined,
    formData: FormData,
  ): Promise<ActionState> {
    "use server";
    const email = formData.get("email");
    const password = formData.get("password");
    if (typeof email !== "string" || typeof password !== "string") {
      return { error: "Email and password are required" };
    }
    await signIn("credentials", {
      email,
      password,
      redirectTo: "/dashboard",
    });
    return {};
  }

  async function handleSignIn(formData: FormData) {
    "use server";
    const email = formData.get("email");
    if (typeof email !== "string" || !email.includes("@")) {
      throw new Error("Valid email required");
    }
    await signIn("email", {
      email,
      redirectTo: "/dashboard",
    });
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-base-200 px-4 py-12">
      <div className="flex w-full max-w-5xl flex-col gap-6 lg:flex-row">
        <CredentialsCard action={handleCredentials} />
        <SignInCard action={handleSignIn} />
      </div>
    </main>
  );
}
