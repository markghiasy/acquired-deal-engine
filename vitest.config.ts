import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // Must precede "@" so the more specific marker resolves first.
      "server-only": path.resolve(__dirname, "evals/stubs/server-only.ts"),
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "evals/**/*.eval.test.ts"],
    environment: "node",
    // Live LLM cases can retry once, so give each case generous headroom.
    testTimeout: 180_000,
    hookTimeout: 60_000,
    // Cases hit the same rate-limited API; keep them sequential and ordered.
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
