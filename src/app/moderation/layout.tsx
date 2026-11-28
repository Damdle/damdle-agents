import { notFound } from "next/navigation";
import { AppFrame } from "@/components/app-frame";
import { getIsModerator } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function ModerationLayout({ children }: { children: React.ReactNode }) {
  if (isSupabaseConfigured && !(await getIsModerator())) notFound();
  return <AppFrame>{children}</AppFrame>;
}
