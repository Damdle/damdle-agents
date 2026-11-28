import Image from "next/image";

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";

/** An agent's picture: its crew portrait, or its initials on Damdle Forest. Decorative; the name is always beside it. */
export function AgentAvatar({ name, src, size = 48 }: { name: string; src: string | null; size?: number }) {
  const px = `${size}px`;
  return (
    <span aria-hidden style={{ width: px, height: px }} className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-forest text-sm font-extrabold text-lime">
      {src ? <Image src={src} alt="" width={size} height={size} sizes={px} className="h-full w-full object-cover" /> : initialsOf(name)}
    </span>
  );
}
