import { NextRequest, NextResponse } from "next/server";
import { decrypt, SESSION_COOKIE } from "@/lib/session";

// Optimistic check only. Real authorization happens in lib/dal.ts on every page and route.
export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const session = await decrypt(req.cookies.get(SESSION_COOKIE)?.value);
  if (path.startsWith("/convite/")) return NextResponse.next();
  if (path === "/login") {
    return session ? NextResponse.redirect(new URL("/", req.nextUrl)) : NextResponse.next();
  }
  if (!session) return NextResponse.redirect(new URL("/login", req.nextUrl));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|jelly.png|jelly-256.png|pulse.js|prototipo).*)"],
};
