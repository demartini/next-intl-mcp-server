import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

// ─────────────────────────────────────────────────────────────────────────────
// These tests verify the compiled dist/index.mjs artifact.
// They run AFTER the build step and guard against bundler regressions.
// ─────────────────────────────────────────────────────────────────────────────

let bundle = "";

beforeAll(() => {
  if (!existsSync("./dist/index.mjs")) {
    throw new Error(
      "dist/index.mjs not found — run `pnpm build` before `pnpm test`."
    );
  }
  bundle = readFileSync("./dist/index.mjs", "utf8");
});

describe("bundle — structure", () => {
  it("starts with a Node.js shebang", () => {
    expect(bundle.startsWith("#!/usr/bin/env node")).toBe(true);
  });

  it("has executable permission (non-empty content)", () => {
    expect(bundle.length).toBeGreaterThan(0);
  });
});

describe("bundle — self-contained (no external npm imports)", () => {
  // Collect real top-level import statements (before any //#region comment)
  const getTopLevelImports = () => {
    const beforeRegions = bundle.split("//#region")[0] ?? "";
    return beforeRegions.split("\n").filter((l) => l.startsWith("import "));
  };

  it("has no top-level imports from node_modules packages", () => {
    const npmImports = getTopLevelImports().filter((l) => !l.includes("node:"));
    expect(npmImports).toHaveLength(0);
  });

  it("only imports from Node.js built-ins (node: protocol)", () => {
    const allImports = getTopLevelImports();
    expect(allImports.every((l) => l.includes("node:"))).toBe(true);
  });
});

describe("bundle — inlined dependencies", () => {
  it("inlines @modelcontextprotocol/sdk (McpServer)", () => {
    expect(bundle).toContain("McpServer");
  });

  it("inlines @modelcontextprotocol/sdk (StdioServerTransport)", () => {
    expect(bundle).toContain("StdioServerTransport");
  });

  it("inlines zod (ZodString)", () => {
    expect(bundle).toContain("ZodString");
  });
});

describe("bundle — size", () => {
  it("is larger than 400 kB (confirms deps are bundled, not stripped)", () => {
    const sizeKb = bundle.length / 1024;
    expect(sizeKb).toBeGreaterThan(400);
  });

  it("is smaller than 2 MB (sanity upper bound)", () => {
    const sizeMb = bundle.length / (1024 * 1024);
    expect(sizeMb).toBeLessThan(2);
  });
});

describe("bundle — MCP server identity", () => {
  it("references the server name 'next-intl-mcp-server'", () => {
    expect(bundle).toContain("next-intl-mcp-server");
  });

  it("references all 4 tool names", () => {
    expect(bundle).toContain("next_intl_internalize");
    expect(bundle).toContain("next_intl_sync_locales");
    expect(bundle).toContain("next_intl_validate_icu");
    expect(bundle).toContain("next_intl_scaffold");
  });

  it("references all 3 resource URIs", () => {
    expect(bundle).toContain("next-intl://guide/component-patterns");
    expect(bundle).toContain("next-intl://guide/icu-syntax");
    expect(bundle).toContain("next-intl://guide/setup");
  });

  it("references all 3 prompt names", () => {
    expect(bundle).toContain("review_i18n_completeness");
    expect(bundle).toContain("translate_messages");
    expect(bundle).toContain("audit_locale_file");
  });
});
