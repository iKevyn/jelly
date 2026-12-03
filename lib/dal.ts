import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { readSession } from "./session";
import { one } from "./db";

export type User = { id: number; email: string; name: string; role: "admin" | "client"; store_id: string | null };

/**
 * Current user, always re-read from the database so that removing a user
 * or changing their store takes effect immediately (the cookie alone is not trusted).
 */
export const getUser = cache(async (): Promise<User | null> => {
  const s = await readSession();
  if (!s?.uid) return null;
  return one<User>("select id, email, name, role, store_id from users where id = $1", [s.uid]);
});

export async function requireUser() {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== "admin") notFound();
  return u;
}

/** Admin sees any store. A client only sees their own; any other store id is a 404. */
export async function requireStore(storeId: string) {
  const u = await requireUser();
  if (u.role !== "admin" && u.store_id !== storeId) notFound();
  const store = await one<Store>(
    "select id, name, platform, domain, color, public_key, brand_primary, brand_accent, brand_logo_bg, (brand_logo is not null) has_logo, brand_at from stores where id = $1",
    [storeId],
  );
  if (!store) notFound();
  return { user: u, store };
}

/** Same rule for route handlers: returns null instead of redirecting. */
export async function canSeeStore(storeId: string) {
  const u = await getUser();
  if (!u) return false;
  return u.role === "admin" || u.store_id === storeId;
}

export type Store = {
  id: string; name: string; platform: string; domain: string; color: string; public_key: string;
  brand_primary: string | null; brand_accent: string | null; brand_logo_bg: string | null; has_logo: boolean; brand_at: string | null;
};
