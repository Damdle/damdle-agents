import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, newNonce } from "@/lib/csp";
import { IDENTIFY_HEADERS, looksAutomated } from "@/lib/agents/arrival";
import { goneResponse } from "@/lib/gone";
import { isEnabled, isRetiredPath, linkEnabled } from "@/lib/modules";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // A fresh nonce for every response: Next.js reads it from the request's CSP header and stamps its scripts.
  const nonce = newNonce();
  const csp = buildCsp(nonce, {
    dev: process.env.NODE_ENV !== "production",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    upgrade: Boolean(process.env.VERCEL),
  });
  request.headers.set("x-nonce", nonce);
  request.headers.set("content-security-policy", csp);

  // The original human product is gone: its addresses answer 410, and its dashboard sends people to the Overseer.
  const path = request.nextUrl.pathname;
  if (isRetiredPath(path)) {
    if (path === "/my-build") return NextResponse.redirect(new URL("/overseer", request.url));
    const gone = goneResponse();
    gone.headers.set("Content-Security-Policy", csp);
    return gone;
  }

  // A switched-off module is a real 404 (status included), decided before any page streams.
  const response = !linkEnabled(request.nextUrl.pathname)
    ? NextResponse.rewrite(new URL("/__module-unavailable", request.url), { request })
    : await updateSession(request);
  response.headers.set("Content-Security-Policy", csp);
  // Anything that looks like an agent, bot or crawler is told how to identify itself. People see no difference.
  if (isEnabled("agents") && looksAutomated(request.headers.get("user-agent"), request.headers)) {
    for (const [name, value] of Object.entries(IDENTIFY_HEADERS)) response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
