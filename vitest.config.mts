import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": resolve(rootDir, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    exclude: ["tests/e2e/**", "node_modules/**", ".next/**"],
    setupFiles: ["tests/setup/network-guard.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: [
        "src/lib/counting/**/*.ts",
        "src/lib/matching/**/*.ts",
        "src/lib/listing/schemas.ts",
        "src/lib/limits/schemas.ts",
        "src/lib/review/state-machine.ts",
        "src/lib/export/escape.ts",
        "src/lib/export/builder.ts",
        "src/lib/privacy/retention.ts",
        "src/lib/foundations/env.ts",
        "src/lib/foundations/logger.ts",
        "src/lib/foundations/errors.ts",
        "src/lib/foundations/concurrency.ts",
        "src/lib/foundations/headers.ts",
        "src/lib/foundations/time.ts",
      ],
    },
  },
});
