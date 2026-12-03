import Link from "next/link";
import TopBar from "@/components/TopBar";
import { requireStore } from "@/lib/dal";
import { alertsFor, elementStats, summary } from "@/lib/stats";
import { weeklyDigest } from "@/lib/digest";
import CopyBox from "./copy";

export default async function Digest({ params }: { params: Promise<{ store: string }> }) {
  const { store: id } = await params;
  const { user, store } = await requireStore(id);
  const [sum, els, alerts] = await Promise.all([summary(id, 7), elementStats(id, 7), alertsFor(id)]);
  const text = weeklyDigest(store.name, sum, els, alerts);
  return (
    <>
      <TopBar user={user} current={id} />
      <main>
        <div className="hello">
          <div><h1>Resumo da semana</h1><p>Texto pronto para mandar no WhatsApp de {store.name}. Revise antes de enviar.</p></div>
          <div className="spacer" />
          <Link href={`/loja/${id}?d=7`} className="btn ghost sm">Voltar ao painel</Link>
        </div>
        <CopyBox text={text} />
      </main>
    </>
  );
}
