import { Icon } from "./icons/icon";

export function OrgVerifiedBadge({ verified }: { verified: boolean }) {
  if (!verified) return null;
  return (
    <span
      title="Damdle checked that this organisation is real and that its admins represent it."
      className="inline-flex items-center gap-1 rounded-full bg-lime-wash px-2 py-0.5 text-xs font-bold text-ink"
    >
      <Icon name="organisation-verified" className="h-3.5 w-3.5" />
      Verified by Damdle
    </span>
  );
}

export function OrgMark({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-sand font-extrabold text-ink ${size === "lg" ? "h-16 w-16 text-xl" : "h-12 w-12"}`}>
      {letters || "?"}
    </span>
  );
}
