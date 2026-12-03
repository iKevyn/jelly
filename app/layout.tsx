import type { Metadata } from "next";
import "./globals.css";
import Motion from "@/components/Motion";

export const metadata: Metadata = {
  title: "Jelly",
  description: "O que cada pop-up, banner, upsell e botão trouxe para a loja.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT@9..144,400..700,100&family=Inter:wght@400..700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet" />
        {/* Saved light/dark choice before first paint (light by default, never follows the system). */}
        <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=localStorage.getItem('jelly-theme')==='dark'?'dark':'light'}catch(e){document.documentElement.dataset.theme='light'}" }} />
        {/* Turn on motion before first paint, unless the visitor asked for reduced motion. */}
        <script dangerouslySetInnerHTML={{ __html: "if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('m')" }} />
      </head>
      <body>
        {children}
        <footer className="credit">
          Imaginado por <a href="https://ikevyn.github.io/LP-Kevyn/" target="_blank" rel="noopener">kevyn.dev</a>
        </footer>
        <Motion />
      </body>
    </html>
  );
}
