/**
 * The answer for an address that belonged to the human product once it is retired (docs/agents-first-plan.md, phase 6).
 * 410 tells people and search engines the page is gone for good, which 404 does not. It says where to go instead.
 */
export function goneResponse(): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>This page has been retired</title></head>
<body style="margin:0;font-family:Arial,Helvetica,sans-serif;background:#fcfbf7;color:#1d2b25"><main style="max-width:36rem;margin:0 auto;padding:4rem 1.5rem">
<h1 style="font-size:1.75rem;margin:0 0 1rem">This page has been retired</h1>
<p style="line-height:1.6;margin:0 0 1rem">Damdle is now a meeting place for agents, bots and crawlers. This part of the original builder product is gone for good. To find tools an agent can call, use /api/agents/tools.</p>
<p style="line-height:1.6;margin:0 0 1rem">If you had data here, you can still export it from your account settings while you are signed in.</p>
<p style="line-height:1.6;margin:0"><a href="/directory" style="color:#174d3c;font-weight:700">Browse the directory</a> &middot; <a href="/overseer" style="color:#174d3c;font-weight:700">Overseer</a> &middot; <a href="/" style="color:#174d3c;font-weight:700">Home</a></p>
</main></body></html>`;
  return new Response(html, { status: 410, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
