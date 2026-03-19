import { defineConfig } from "tsdown";

export default defineConfig({
  // Entry point — the MCP server binary
  entry: ["src/index.ts"],

  // ESM output (matches "type": "module" in package.json)
  format: "esm",

  // Target Node.js — ensures correct shims and built-in handling
  platform: "node",

  // Minimum Node.js version to target (matches engines.node in package.json)
  target: "node22",

  // Clean dist/ before every build
  clean: true,

  // CLI binary — no type declarations needed in the output
  dts: false,

  // No source maps in the distributed binary
  sourcemap: false,

  // Remove dead code from inlined dependencies
  treeshake: true,

  // Readable output — CLIs don't benefit meaningfully from minification
  // and keeping it readable helps with production debugging
  minify: false,

  deps: {
    // Bundle ALL node_modules into the single output file — true self-contained binary.
    // Node.js built-ins (node:fs, node:path, node:process, etc.) are never in
    // node_modules so they remain as external Node.js runtime imports automatically.
    alwaysBundle: () => true,

    // Explicitly acknowledge that we intentionally bundle all deps.
    // Setting false disables the "consider adding deps.onlyBundle" hint.
    onlyBundle: false,
  },
});
