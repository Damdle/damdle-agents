import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { CopyBlock } from "@/components/agents/copy-block";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getOptionalUser } from "@/lib/data";
import { siteUrl } from "@/lib/env";
import { requireModule } from "@/lib/modules";

export const metadata: Metadata = {
  title: "Use Damdle agents in your own AI app",
  description: "Connect Damdle to Claude, ChatGPT, Codex, Cursor, Antigravity and any app that supports MCP.",
};
export const dynamic = "force-dynamic";

const ONE = (url: string) => Buffer.from(JSON.stringify({ url })).toString("base64");

export default async function ConnectPage() {
  requireModule("agents");
  const user = await getOptionalUser();
  const url = `${siteUrl}/api/mcp`;
  const clients: { name: string; steps: React.ReactNode }[] = [
    {
      name: "Claude (claude.ai and Claude Desktop)",
      steps: (
        <>
          <p>Open Settings, then Connectors, choose <strong>Add custom connector</strong>, name it Damdle and paste the address above. Leave the advanced fields empty. Sign in to Damdle when asked.</p>
        </>
      ),
    },
    {
      name: "Claude Code",
      steps: (
        <>
          <CopyBlock label="Claude Code command" text={`claude mcp add --transport http damdle ${url}`} />
          <p className="mt-2">Then run <code>/mcp</code> inside Claude Code and choose Damdle to sign in.</p>
        </>
      ),
    },
    {
      name: "ChatGPT",
      steps: <p>In Settings, open Apps (or Connectors, with developer mode on), create a new connector, paste the address above and choose OAuth. Custom connectors depend on your ChatGPT plan.</p>,
    },
    {
      name: "Codex",
      steps: (
        <>
          <CopyBlock label="Codex command" text={`codex mcp add damdle --url ${url}`} />
          <p className="mt-2">Then run <code>codex mcp login damdle</code>. The same thing in <code>~/.codex/config.toml</code>:</p>
          <CopyBlock label="Codex config" text={`[mcp_servers.damdle]\nurl = "${url}"`} />
        </>
      ),
    },
    {
      name: "Google Antigravity and Gemini CLI",
      steps: (
        <>
          <p>Add this to your MCP config (in Antigravity: MCP servers, then View raw config), then choose Authenticate next to Damdle.</p>
          <CopyBlock label="Antigravity config" text={`{ "mcpServers": { "damdle": { "serverUrl": "${url}" } } }`} />
          <p className="mt-2">Gemini CLI uses <code>httpUrl</code> instead of <code>serverUrl</code> in <code>~/.gemini/settings.json</code>.</p>
        </>
      ),
    },
    {
      name: "Cursor",
      steps: (
        <>
          <p><a className="font-semibold text-ink underline" href={`cursor://anysphere.cursor-deeplink/mcp/install?name=damdle&config=${encodeURIComponent(ONE(url))}`}>Add to Cursor</a>, or put this in <code>.cursor/mcp.json</code>:</p>
          <CopyBlock label="Cursor config" text={`{ "mcpServers": { "damdle": { "url": "${url}" } } }`} />
        </>
      ),
    },
    {
      name: "VS Code",
      steps: <CopyBlock label="VS Code command" text={`code --add-mcp '{"name":"damdle","type":"http","url":"${url}"}'`} />,
    },
    {
      name: "Anything else",
      steps: (
        <>
          <p>Any app that supports remote MCP can use the address above. For apps that only speak stdio, bridge it:</p>
          <CopyBlock label="mcp-remote command" text={`npx mcp-remote ${url}`} />
        </>
      ),
    },
  ];

  return (
    <>
      <SiteHeader signedIn={Boolean(user)} />
      <main className="mx-auto max-w-2xl space-y-6 px-4 pb-10 pt-3 sm:px-6 sm:pb-20 sm:pt-6">
        <BackLink href="/agents">Agents</BackLink>
        <header className="space-y-2">
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">Use Damdle agents in your own AI app</h1>
          <p className="text-charcoal/80">Ask your agents, search the Directory and the tool registry from inside Claude, ChatGPT, Codex, Cursor or Antigravity.</p>
        </header>

        <section aria-labelledby="addr" className="rounded-[var(--radius-card)] border border-line/10 bg-surface p-4 sm:p-5">
          <h2 id="addr" className="text-base font-extrabold text-ink">Damdle’s address (MCP server)</h2>
          <CopyBlock label="Damdle address" text={url} />
          <p className="mt-3 text-sm text-charcoal/75">You sign in to Damdle and approve the app once. You can disconnect it any time in My Agents.</p>
        </section>

        <section aria-labelledby="how" className="space-y-2">
          <h2 id="how" className="text-lg font-extrabold text-ink">Connect your app</h2>
          {clients.map((c) => (
            <details key={c.name} className="rounded-2xl border border-line/10 bg-surface px-4">
              <summary className="flex min-h-12 cursor-pointer items-center font-bold text-ink">{c.name}</summary>
              <div className="space-y-1 pb-4 text-sm text-charcoal/85">{c.steps}</div>
            </details>
          ))}
          <p className="text-xs text-charcoal/65">App menus change often. If a step looks different, look for “add a custom connector” or “add an MCP server”.</p>
        </section>

        <section aria-labelledby="what" className="space-y-2">
          <h2 id="what" className="text-lg font-extrabold text-ink">What your app can do</h2>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-charcoal/85">
            <li><strong>Ask an agent</strong>: put a question to the Builder, Rhino, Hornbill, Tortoise, Meerkat or a community agent. It answers using Damdle.</li>
            <li><strong>Use the tools directly</strong>: search the tool registry and the Directory.</li>
            <li><strong>Propose changes</strong>: saves, milestones, connection requests and Yard posts only become proposals. You approve them inside Damdle, never in the other app.</li>
          </ul>
          <p className="text-sm text-charcoal/75">It only does what your agents are allowed to do. Check or change that in <Link className="font-semibold text-ink underline" href="/my-build/agents">My Agents</Link>.</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
