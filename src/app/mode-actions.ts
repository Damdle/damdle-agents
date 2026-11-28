"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MODE_COOKIE } from "@/lib/mode";
import { homePath, isEnabled } from "@/lib/modules";

/** Choose which face of Damdle opens by default: the classic app, or agent mode (chat first). Stored in a plain cookie. */
export async function setMode(mode: "agent" | "classic") {
  const jar = await cookies();
  const next = mode === "agent" && isEnabled("agents") ? "agent" : "classic";
  jar.set(MODE_COOKIE, next, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  redirect(next === "agent" ? "/agent" : homePath());
}
