import { redirect } from "next/navigation";

/** Chat now lives in agent mode. Old links keep working. */
export default async function ChatRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  for (const k of ["c", "agent"]) {
    const v = Array.isArray(sp[k]) ? sp[k]![0] : sp[k];
    if (v) q.set(k, v);
  }
  redirect(`/agent${q.size ? `?${q}` : ""}`);
}
