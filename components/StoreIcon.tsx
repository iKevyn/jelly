/** Store avatar: the store's official favicon on a white tile, or its initial when there is none. */
export default function StoreIcon({ s, size = 28 }: { s?: { id: string; name: string; color: string; has_icon?: boolean; brand_at?: string | null }; size?: number }) {
  if (s?.has_icon) {
    return (
      <span className="sicon" style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/brand/${s.id}/logo?kind=icon&v=${encodeURIComponent(String(s.brand_at ?? ""))}`} alt="" />
      </span>
    );
  }
  return <span className="av" style={{ background: s?.color ?? "var(--bg-3)", width: size, height: size }}>{s ? s.name[0] : "★"}</span>;
}
