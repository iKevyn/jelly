import LoginForm from "./form";
import ThemeToggle from "@/components/ThemeToggle";

export default function LoginPage() {
  return (
    <div className="loginwrap">
      <ThemeToggle fixed />
      <div className="lbox">
        <span className="logo">{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/jelly.png" alt="" width={26} height={26} />Jelly</span>
        <h1>Entrar</h1>
        <p>Veja o que cada elemento da sua loja está <mark>trazendo</mark>.</p>
        <LoginForm />
      </div>
    </div>
  );
}
