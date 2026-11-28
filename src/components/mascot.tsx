import Image from "next/image";

/**
 * The Damdle builder, from the designer's final 3D set (master doc 19). One place for every pose,
 * so files and sizes stay consistent. `-line` poses are the one-colour line art; `head-mono`
 * is the flat Damdle Forest head for small and one-colour use.
 */
export const MASCOT_POSES = {
  gathering: [1100, 1042],
  carrying: [1084, 1100],
  building: [1077, 1100],
  helping: [1053, 1100],
  celebrating: [915, 1100],
  standing: [861, 1100],
  thinking: [861, 1100],
  head: [1099, 1100],
  "head-mono": [257, 272],
  "gathering-line": [486, 366],
  "carrying-line": [359, 406],
  "building-line": [495, 399],
  "helping-line": [398, 447],
  "celebrating-line": [375, 448],
  "standing-line": [348, 450],
  "thinking-line": [328, 450],
} as const satisfies Record<string, readonly [number, number]>;

export type MascotPose = keyof typeof MASCOT_POSES;

export function Mascot({
  pose,
  alt = "",
  className = "h-auto w-24",
  priority = false,
  sizes,
}: {
  pose: MascotPose;
  /** Leave empty when the mascot is decoration next to text that says the same thing. */
  alt?: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const [width, height] = MASCOT_POSES[pose];
  return (
    <Image
      src={`/brand/mascot-${pose}.webp`}
      alt={alt}
      width={width}
      height={height}
      priority={priority}
      sizes={sizes ?? "(max-width: 640px) 50vw, 360px"}
      className={className}
    />
  );
}

/**
 * The rest of the cast, from the same designer set: the rhino, the hornbill, the tortoise and the
 * meerkat (files in public/brand/cast-*.webp). Full-body cut-outs; use them for explainers, the
 * About story and, later, each character's own area, never as decoration on every screen.
 */
export const CAST = {
  rhino: [713, 1100],
  hornbill: [1100, 1080],
  tortoise: [957, 1100],
  meerkat: [570, 1100],
} as const satisfies Record<string, readonly [number, number]>;

export type CastName = keyof typeof CAST;

export function Cast({
  name,
  alt = "",
  className = "h-auto w-24",
  sizes,
}: {
  name: CastName;
  alt?: string;
  className?: string;
  sizes?: string;
}) {
  const [width, height] = CAST[name];
  return (
    <Image
      src={`/brand/cast-${name}.webp`}
      alt={alt}
      width={width}
      height={height}
      sizes={sizes ?? "(max-width: 640px) 50vw, 360px"}
      className={className}
    />
  );
}
