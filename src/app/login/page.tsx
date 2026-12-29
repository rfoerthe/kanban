import { redirect } from "next/navigation";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSession } from "@/features/auth/session";
import { safeDestination } from "@/features/auth/pages";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const destination = safeDestination((await searchParams).next);
  if (await getSession()) redirect(destination);
  return <LoginForm destination={destination} />;
}
