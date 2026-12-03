"use client";
import { useRouter } from "next/navigation";
import StoreIcon from "./StoreIcon";

type S = { id: string; name: string; color: string; has_icon: boolean; brand_at: string | null };

export default function StorePicker({ stores, current, admin, days }: {
  stores: S[]; current: string; admin: boolean; days: number;
}) {
  const router = useRouter();
  const s = stores.find((x) => x.id === current);
  return (
    <div className="picker">
      <StoreIcon s={s} />
      <select
        aria-label="Loja"
        value={current}
        disabled={!admin}
        onChange={(e) => router.push(e.target.value === "all" ? `/admin?d=${days}` : `/loja/${e.target.value}?d=${days}`)}
      >
        {admin && <option value="all">Todas as lojas</option>}
        {stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    </div>
  );
}
