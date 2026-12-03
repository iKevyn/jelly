import Link from "next/link";
import { sql } from "@/lib/db";
import type { Store, User } from "@/lib/dal";
import { logout } from "@/app/actions";
import { PERIODS } from "@/lib/format";
import StorePicker from "./StorePicker";
import Tour from "./Tour";
import ThemeToggle from "./ThemeToggle";

export default async function TopBar({ user, current, days, basePath, section, brand }: {
  user: User; current?: string; days?: number; basePath?: string; section?: "lojas" | "usuarios" | "config"; brand?: Store;
}) {
  type Row = { id: string; name: string; color: string; has_icon: boolean; brand_at: string | null };
  const cols = "id, name, color, (brand_icon is not null) has_icon, brand_at::text brand_at";
  const stores = user.role === "admin"
    ? await sql<Row>(`select ${cols} from stores order by name`)
    : await sql<Row>(`select ${cols} from stores where id = $1`, [user.store_id]);
  void brand; void basePath;
  return (
    <div className="bar"><nav className="bar-in pill" aria-label="Menu">
      <Link href="/" className="jl" aria-label="Jelly, início">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/jelly.png" alt="" width={28} height={28} />
      </Link>
      <StorePicker stores={stores} current={current ?? "all"} admin={user.role === "admin"} days={days ?? 7} />
      {user.role === "admin" && (
        <>
          <span className="pill-sep" aria-hidden="true" />
          <Link href="/admin/usuarios" className={"nav-item" + (section === "usuarios" ? " on" : "")}>Usuários</Link>
          <Link href="/admin/lojas" className={"nav-item" + (section === "config" ? " on" : "")}>Lojas</Link>
        </>
      )}
      <span className="pill-sep" aria-hidden="true" />
      <Tour />
      <ThemeToggle />
      <div className="who">
        <span className="me" title={user.email}>{user.name.slice(0, 1).toUpperCase()}</span>
        <form action={logout}><button>Sair</button></form>
      </div>
    </nav>
    </div>
  );
}

/** Period switch (24h / 7 / 30 days), shown in the page header next to the live count. */
export function Period({ basePath, days }: { basePath: string; days: number }) {
  return (
    <div className="seg period" role="group" aria-label="Período">
      {PERIODS.map((p) => (
        <Link key={p.d} href={`${basePath}?d=${p.d}`} className={p.d === days ? "on" : ""}>{p.label}</Link>
      ))}
    </div>
  );
}
