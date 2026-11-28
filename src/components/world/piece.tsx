import Image from "next/image";

/**
 * Cut-out objects from the designer's 3D world (public/pieces; masters in design/pieces), placed
 * where a page already has empty room: no box, no background, no height of their own.
 * On phones the piece floats at the top right of the title block so the text wraps around it;
 * from `sm` up it sits in the header's empty right-hand area (the header section must be
 * `relative`). Decorative: hidden from assistive tech.
 */
const PIECES = {
  toolbox: { size: [560, 409], width: "w-[84px] sm:w-36" },
  blueprint: { size: [560, 189], width: "w-[96px] sm:w-44" },
  raft: { size: [202, 79], width: "w-20 sm:w-32" },
  jetty: { size: [600, 271], width: "w-[104px] sm:w-44" },
  platform: { size: [560, 288], width: "w-[92px] sm:w-40" },
  plot: { size: [234, 320], width: "w-10 sm:w-16" },
  sacks: { size: [192, 177], width: "w-[64px] sm:w-[72px]" },
  globe: { size: [152, 155], width: "w-[60px] sm:w-24" },
  lifering: { size: [140, 194], width: "w-11 sm:w-16" },
  lodge: { size: [680, 600], width: "w-[76px] sm:w-28" },
  compass: { size: [520, 520], width: "w-[60px] sm:w-20" },
  bridge: { size: [720, 312], width: "w-[104px] sm:w-44" },
  "notice-board": { size: [440, 492], width: "w-[60px] sm:w-24" },
  "rope-coil": { size: [480, 300], width: "w-[84px] sm:w-24" },
} as const;

export type PieceName = keyof typeof PIECES;

export function Piece({ name, right = "sm:right-0" }: { name: PieceName; right?: string }) {
  const { size, width } = PIECES[name];
  return (
    <Image
      src={`/pieces/${name}.webp`}
      alt=""
      aria-hidden
      width={size[0]}
      height={size[1]}
      sizes="(max-width: 640px) 104px, 176px"
      className={`pointer-events-none float-right mb-1 ml-3 h-auto select-none drop-shadow-sm sm:absolute sm:top-2 sm:float-none sm:m-0 ${right} ${width}`}
    />
  );
}

const FIGURES = {
  together: [1100, 484],
  "story-dream": [407, 520],
  "story-gather": [620, 474],
  "story-build": [620, 482],
  "story-thrive": [620, 340],
} as const satisfies Record<string, readonly [number, number]>;

export type FigureName = keyof typeof FIGURES;

/**
 * The builder and the cast, composed from the designer's final full-body cut-outs
 * (public/pieces): characters stand directly on the page with no frame or background. Describe
 * them in `alt` when they carry the story.
 */
export function Figure({ name, alt = "", className = "", sizes = "(max-width: 768px) 90vw, 460px" }: { name: FigureName; alt?: string; className?: string; sizes?: string }) {
  const [w, h] = FIGURES[name];
  return (
    <Image src={`/pieces/${name}.webp`} alt={alt} width={w} height={h} sizes={sizes} className={`h-auto max-w-full select-none drop-shadow-sm ${className}`} />
  );
}
