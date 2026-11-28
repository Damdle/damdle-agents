import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Each database suite applies the full migration history to its own PGlite instance.
    // Bound parallelism so the migration hooks finish reliably on CI and developer machines.
    maxWorkers: 4,
    hookTimeout: 60_000,
  },
});
