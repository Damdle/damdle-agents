"use client";

import { Mascot } from "@/components/mascot";
import { useEffect } from "react";
import { Button } from "@/components/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex max-w-3xl flex-col justify-center gap-8 px-6 py-20 sm:flex-row sm:items-center">
      <Mascot pose="thinking" sizes="128px" className="mx-auto h-auto w-32 shrink-0 sm:mx-0" />
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-ink">Something came loose.</h1>
        <p className="mt-3 text-charcoal/75">That didn&rsquo;t work as it should. Try again, and if it keeps happening, let us know.</p>
        <Button type="button" variant="secondary" onClick={reset} className="mt-6">
          Try again
        </Button>
      </div>
    </main>
  );
}
