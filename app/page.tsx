import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";

export default async function Home() {
  const u = await requireUser();
  redirect(u.role === "admin" ? "/admin" : `/loja/${u.store_id}`);
}
