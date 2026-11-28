"use client";

import { useEffect } from "react";

/** Last resort when the root layout itself fails. Plain markup: no app styles or components can be trusted here. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#fcfbf7", color: "#174d3c", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 560, margin: "0 auto", padding: "96px 24px" }}>
          <h1 style={{ fontSize: 28, margin: 0 }}>Something came loose.</h1>
          <p style={{ marginTop: 12, color: "#3d4a44" }}>That didn&rsquo;t work as it should. Try again, and if it keeps happening, let us know.</p>
          <button type="button" onClick={reset} style={{ marginTop: 24, background: "#174d3c", color: "#fff", border: 0, borderRadius: 999, padding: "12px 24px", fontWeight: 700, cursor: "pointer" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
