import TopBar from "@/components/TopBar";
import ActionForm from "@/components/Forms";
import { requireAdmin } from "@/lib/dal";
import { sql } from "@/lib/db";
import { createUser, deleteUser, resetPassword, revokeInvite } from "../actions";
import InviteForm from "@/components/InviteForm";

export default async function Users() {
  const me = await requireAdmin();
  const stores = await sql<{ id: string; name: string }>("select id, name from stores order by name");
  const users = await sql<{ id: number; email: string; name: string; role: string; store: string | null }>(
    "select u.id, u.email, u.name, u.role, s.name store from users u left join stores s on s.id = u.store_id order by u.role, s.name, u.name",
  );
  const invites = await sql<{ token: string; label: string | null; store: string; expires: string }>(
    "select i.token, i.label, s.name store, to_char(i.expires_at at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') expires from invites i join stores s on s.id = i.store_id where i.used_at is null and i.expires_at > now() order by i.created_at desc",
  );
  return (
    <>
      <TopBar user={me} section="usuarios" />
      <main>
        <div className="hello"><div><h1>Usuários</h1><p>Cada cliente entra e vê só a própria loja. Admin vê todas.</p></div></div>

        <section className="panel">
          <h3>Novo acesso</h3>
          <ActionForm action={createUser} submit="Criar acesso">
            <div className="grid-form">
              <label className="field"><span>Nome</span><input name="name" required /></label>
              <label className="field"><span>E-mail</span><input name="email" type="email" required /></label>
              <label className="field"><span>Senha inicial</span><input name="password" type="text" minLength={8} required placeholder="mínimo 8 caracteres" /></label>
              <label className="field"><span>Tipo</span>
                <select name="role" defaultValue="client"><option value="client">Cliente (vê uma loja)</option><option value="admin">Admin (vê tudo)</option></select>
              </label>
              <label className="field"><span>Loja do cliente</span>
                <select name="store" defaultValue=""><option value="">Escolha</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </label>
            </div>
          </ActionForm>
        </section>

        <section className="panel">
          <h3>Link de convite</h3>
          <p className="muted">O cliente abre o link, cadastra e-mail e senha e só vê a loja escolhida.</p>
          <InviteForm stores={stores} />
          {invites.length > 0 && (
            <div className="list">
              {invites.map((i) => (
                <div className="li" key={i.token}>
                  <div className="grow"><b>{i.label || "Convite"}</b><small>/convite/{i.token} · vale até {i.expires}</small></div>
                  <span className="tagr">{i.store}</span>
                  <form action={revokeInvite}><input type="hidden" name="token" value={i.token} /><button className="btn sm danger">Cancelar</button></form>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <h3>Quem tem acesso</h3>
          <div className="list">
            {users.map((u) => (
              <div className="li" key={u.id}>
                <div className="grow"><b>{u.name}</b><small>{u.email}</small></div>
                <span className={"tagr " + (u.role === "admin" ? "admin" : "")}>{u.role === "admin" ? "Admin · todas as lojas" : u.store}</span>
                <details className="edit-el">
                  <summary>Trocar senha</summary>
                  <ActionForm action={resetPassword} submit="Salvar senha">
                    <input type="hidden" name="id" value={u.id} />
                    <label className="field"><span>Nova senha</span><input name="password" minLength={8} required /></label>
                  </ActionForm>
                </details>
                {u.id !== me.id && (
                  <form action={deleteUser}><input type="hidden" name="id" value={u.id} /><button className="btn sm danger">Remover</button></form>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
