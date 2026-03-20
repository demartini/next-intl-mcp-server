import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Each test file gets its own isolated context
    isolate: true,

    // Glob pattern — all *.test.ts files under test/
    include: ["test/**/*.test.ts"],

    // Coverage via Node.js built-in v8 instrumentation (no transpilation overhead)
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: [
        "src/index.ts", // MCP wiring — not unit-testable in isolation
        "src/resources/**", // Static markdown strings — no logic to cover
        "src/prompts/**", // Pure string builders — covered indirectly
        "src/utils/package-info.ts", // Pure version strings — no logic to cover
      ],
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
      // Fail the build if coverage drops below these thresholds
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 70,
        statements: 80,
      },
    },

    // Human-readable output
    reporters: "verbose",
  },
});
