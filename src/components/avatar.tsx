"use client";

import Image from "next/image";
import { useState } from "react";
import { safeAvatarSrc } from "@/lib/avatar";

export function initials(name: string | null) {
  return (
    (name ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
}

/**
 * A builder's picture: their photo when they have one, otherwise their initials on Damdle
 * Forest. If the photo fails to load the initials show instead. Decorative: the name is always
 * written beside it.
 */
export function Avatar({ name, src, size = "md" }: { name: string | null; src?: string | null; size?: "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : safeAvatarSrc(src);
  const dims = size === "lg" ? "h-16 w-16 text-xl" : "h-12 w-12 text-base";
  const px = size === "lg" ? 64 : 48;
  return (
    <span
      aria-hidden
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-forest font-extrabold text-lime ${dims}`}
    >
      {photo ? (
        <Image
          src={photo}
          alt=""
          width={px}
          height={px}
          sizes={`${px}px`}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
