"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * A site's logo. Logos come from Google's favicon service via `logoUrlFor`. Without one, or if the file fails to load, a monogram tile keeps the
 * layout steady. Decorative: the name sits right beside it.
 */
export function ResourceLogo({ title, logoUrl, className = "" }: { title: string; logoUrl: string | null; className?: string }) {
  const [failed, setFailed] = useState(false);
  const initial = title.trim().charAt(0).toUpperCase() || "?";
  const box = `flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl ${className}`;

  if (!logoUrl || failed) {
    return (
      <span aria-hidden className={`${box} bg-sand text-xl font-extrabold text-ink`}>
        {initial}
      </span>
    );
  }
  return (
    <span aria-hidden className={`${box} border border-line/10 bg-white p-2`}>
      <Image
        src={logoUrl}
        alt=""
        width={48}
        height={48}
        unoptimized
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
