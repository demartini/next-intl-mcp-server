import { describe, expect, it } from "vitest";
import { syncLocales } from "../src/tools/sync-locales.ts";

// ── Module-level regex constants ──────────────────────────────────────────────
const RE_MISSING = /missing/i;

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const EN = JSON.stringify({
  Nav: { home: "Home", about: "About" },
  Footer: { copy: "© 2025", links: { privacy: "Privacy" } },
});

const PT_PARTIAL = JSON.stringify({
  Nav: { home: "Início" },
});

const ES_COMPLETE = JSON.stringify({
  Nav: { home: "Inicio", about: "Acerca" },
  Footer: { copy: "© 2025", links: { privacy: "Privacidad" } },
});

// ── Test helper ──────────────────────────────────────────────────────────────

function findDiff(
  diffs: import("../src/tools/sync-locales.ts").LocaleDiff[],
  locale: string
) {
  const found = diffs.find((d) => d.locale === locale);
  if (!found) {
    throw new Error(`Locale diff for "${locale}" not found`);
  }
  return found;
}

const ES_WITH_EXTRA = JSON.stringify({
  Nav: { home: "Inicio", about: "Acerca", extra: "Extra" },
  Footer: { copy: "© 2025", links: { privacy: "Privacidad" } },
});

// ─────────────────────────────────────────────────────────────────────────────
// In-sync detection
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — in-sync detection", () => {
  it("reports inSync: true when all locales match reference exactly", () => {
    const { inSync } = syncLocales("en", { en: EN, es: ES_COMPLETE });
    expect(inSync).toBe(true);
  });

  it("reports inSync: false when any locale has missing keys", () => {
    const { inSync } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    expect(inSync).toBe(false);
  });

  it("reports inSync: false when any locale has extra keys", () => {
    const { inSync } = syncLocales("en", { en: EN, es: ES_WITH_EXTRA });
    expect(inSync).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Key counting
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — key counting", () => {
  it("counts all flat leaf keys in the reference locale", () => {
    const { totalKeys } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    // Nav.home, Nav.about, Footer.copy, Footer.links.privacy = 4
    expect(totalKeys).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Missing keys
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — missing keys", () => {
  it("identifies missing flat keys", () => {
    const { diffs } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    const pt = findDiff(diffs, "pt");
    expect(pt.missingKeys).toContain("Nav.about");
  });

  it("identifies missing nested keys", () => {
    const { diffs } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    const pt = findDiff(diffs, "pt");
    expect(pt.missingKeys).toContain("Footer.links.privacy");
    expect(pt.missingKeys).toContain("Footer.copy");
  });

  it("reports zero missing keys for a complete locale", () => {
    const { diffs } = syncLocales("en", { en: EN, es: ES_COMPLETE });
    const es = diffs.find((d) => d.locale === "es");
    expect(es?.missingKeys.length ?? 0).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Extra keys
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — extra keys", () => {
  it("identifies keys present in locale but absent from reference", () => {
    const { diffs } = syncLocales("en", { en: EN, es: ES_WITH_EXTRA });
    const es = findDiff(diffs, "es");
    expect(es.extraKeys).toContain("Nav.extra");
  });

  it("reports zero extra keys when locale has no surplus", () => {
    const { diffs } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    const pt = findDiff(diffs, "pt");
    expect(pt.extraKeys.length).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suggested patch
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — suggested patch", () => {
  it("produces a nested patch object for missing keys", () => {
    const { diffs } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    const patch = findDiff(diffs, "pt").suggestedPatch as Record<
      string,
      Record<string, string>
    >;
    expect(patch.Nav?.about).toBe("[TODO:pt] About");
  });

  it("preserves nesting depth in the patch", () => {
    const { diffs } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    const patch = findDiff(diffs, "pt").suggestedPatch as Record<
      string,
      Record<string, Record<string, string>>
    >;
    expect(patch.Footer?.links?.privacy).toBe("[TODO:pt] Privacy");
  });

  it("returns an empty patch when locale is complete", () => {
    const { diffs } = syncLocales("en", { en: EN, es: ES_COMPLETE });
    const patch = findDiff(diffs, "es").suggestedPatch;
    expect(Object.keys(patch)).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Error handling
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — error handling", () => {
  it("handles invalid JSON in reference locale gracefully", () => {
    const result = syncLocales("en", { en: "{ bad json }", pt: "{}" });
    expect(result.inSync).toBe(false);
    expect(result.summary.toLowerCase()).toContain("invalid json");
  });

  it("handles invalid JSON in non-reference locale gracefully", () => {
    const result = syncLocales("en", { en: EN, pt: "not json" });
    expect(result.inSync).toBe(false);
    expect(result.summary.toLowerCase()).toContain("invalid json");
  });

  it("handles missing reference locale gracefully", () => {
    const result = syncLocales("fr", { en: EN, pt: PT_PARTIAL });
    expect(result.inSync).toBe(false);
    expect(result.summary).toContain("fr");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Summary
// ─────────────────────────────────────────────────────────────────────────────

describe("syncLocales — summary message", () => {
  it("produces a positive summary when all locales are in sync", () => {
    const { summary } = syncLocales("en", { en: EN, es: ES_COMPLETE });
    expect(summary.toLowerCase()).toContain("in sync");
  });

  it("includes missing count in summary when out of sync", () => {
    const { summary } = syncLocales("en", { en: EN, pt: PT_PARTIAL });
    expect(summary).toMatch(RE_MISSING);
  });
});
