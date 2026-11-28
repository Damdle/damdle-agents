import { AppFrame } from "@/components/app-frame";

export const dynamic = "force-dynamic";

export default function OverseerLayout({ children }: { children: React.ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
