import Link from "next/link";
import SignupForm from "./form";
import ThemeToggle from "@/components/ThemeToggle";
import { one } from "@/lib/db";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await one<{ store: string }>(
    "select s.name store from invites i join stores s on s.id = i.store_id where i.token = $1 and i.used_at is null and i.expires_at > now()",
    [token],
  );
  return (
    <div className="loginwrap">
      <ThemeToggle fixed />
      <div className="lbox">
        <span className="logo">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/jelly.png" alt="" width={26} height={26} />Jelly</span>
        {inv ? (
          <>
            <h1>Criar acesso</h1>
            <p>Painel da <mark>{inv.store}</mark>. Escolha seu e-mail e senha.</p>
            <SignupForm token={token} />
          </>
        ) : (
          <>
            <h1>Link inválido</h1>
            <p>Este convite já foi usado ou expirou. Peça um novo para quem te enviou.</p>
            <Link className="btn full" href="/login">Ir para o login</Link>
          </>
        )}
      </div>
    </div>
  );
}
