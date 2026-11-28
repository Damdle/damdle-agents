/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS on purpose: resolves the preinstalled Playwright via NODE_PATH. */
(async () => {
// Accessibility audit: axe-core over the public pages, light and dark.
// Usage: start the app (npm run dev), then `node scripts/a11y.cjs [baseUrl]`.
// CommonJS so it resolves the environment's preinstalled Playwright via NODE_PATH.
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default;

const base = process.argv[2] ?? "http://localhost:3000";
const pages = ["/", "/about", "/agents", "/agents/rhino", "/directory", "/directory/join", "/hangout", "/tasks", "/directory?type=tools", "/orgs", "/orgs/new", "/community-standards", "/privacy", "/terms", "/login", "/signup", "/forgot-password", "/no-such-page"];

const browser = await chromium.launch();
let total = 0;
for (const scheme of ["light", "dark"]) {
  for (const path of pages) {
    const context = await browser.newContext({ colorScheme: scheme, viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForTimeout(800);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
    for (const v of violations) {
      total += v.nodes.length;
      console.log(`[${scheme}] ${path}  ${v.id} (${v.impact}) x${v.nodes.length}: ${v.help}`);
      for (const n of v.nodes.slice(0, 3)) console.log(`    ${n.target.join(" ")}  ${(n.failureSummary ?? "").split("\n").slice(1, 2).join(" ").trim()}`);
    }
    await context.close();
  }
}
await browser.close();
console.log(`\n${total} issue instance(s)`);
process.exit(total ? 1 : 0);
})();
