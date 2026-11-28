// Run the MCP Registry import from your own computer, with the same code the daily job uses.
//
//   npm run registry:import
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY, from the environment or .env.local (which git ignores).
// It remembers where it got to in the database, so stopping it and running it again carries on.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const envFile = path.join(root, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

// The app's own modules use "@/..." paths and the "server-only" guard, which only the Next.js build understands.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    const local = specifier.startsWith("@/") ? path.join(root, "src", specifier.slice(2)) : specifier.startsWith(".") && context.parentURL?.includes("/src/") ? path.resolve(path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1")), specifier) : null;
    if (local) {
      const file = [`${local}.ts`, path.join(local, "index.ts")].find((f) => existsSync(f));
      if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const missing = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"].filter((k) => !process.env[k]?.trim());
const { importRegistry } = await import("../src/lib/agents/mcp-registry-run.ts");
if (missing.length) {
  console.error(`Not set: ${missing.join(", ")}. Add them to .env.local, then run this again.`);
  process.exit(1);
}

let pages = 0;
let listed = 0;
let failures = 0;
for (;;) {
  const r = await importRegistry(30_000);
  pages += r.pages;
  listed += r.listed;
  console.log(`pages ${pages}, tools saved ${listed}${r.error ? ` (stopped: ${r.error})` : ""}`);
  if (!r.error && !r.more) break;
  failures = r.error && r.pages === 0 ? failures + 1 : 0;
  if (failures >= 5) {
    console.error("Five failures in a row. Run it again later; it will carry on from here.");
    process.exit(1);
  }
}
console.log("Done.");
