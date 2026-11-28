import { Mascot } from "./mascot";

/** Loading: the builder carrying a log across, in a short restrained loop (master doc 24). */
export function BuildingLoader({ label = "Gathering the pieces…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-4 py-20 text-center">
      <Mascot pose="carrying" priority sizes="96px" className="animate-carry h-auto w-20" />
      <div aria-hidden className="relative h-2 w-40 overflow-hidden rounded-full bg-sand">
        <span className="animate-log absolute inset-y-0 left-0 w-16 rounded-full bg-[#C98B45]" />
      </div>
      <p className="text-sm font-semibold text-charcoal/70">{label}</p>
    </div>
  );
}
