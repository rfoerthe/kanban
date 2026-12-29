import { redirect } from "next/navigation";
import { getSession } from "@/features/auth/session";

export default async function Home() {
  redirect((await getSession()) ? "/boards" : "/login");
}
