import { CORS, clip, parsePulse, saveOrder, storeByPublicKey } from "@/lib/ingest";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

// Fallback for checkouts outside the store (thank you page calls Pulse.purchase).
export async function POST(req: Request) {
  let b: any;
  try { b = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400, headers: CORS }); }
  const store = await storeByPublicKey(b.s, b.k);
  const id = clip(typeof b.id === "string" ? b.id.replace(/^#/, "").trim() : null, 64);
  const total = Number(b.total);
  if (!store || !id || !Number.isFinite(total) || total < 0 || total > 1e6) return new Response(null, { status: 400, headers: CORS });
  // Same id as the webhooks (order number shown to the customer) so both land on one order.
  await saveOrder({
    store: store.id, id, total, ts: new Date(), via: "pixel",
    pulse: parsePulse(clip(b.pulse, 300)), sid: clip(b.sid, 32), source: clip(b.src, 40),
    device: b.d === "mobile" || b.d === "desktop" ? b.d : null,
  });
  return new Response(null, { status: 204, headers: CORS });
}
