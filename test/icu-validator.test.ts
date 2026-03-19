import { describe, expect, it } from "vitest";
import { validateLocaleJson } from "../src/utils/icu-validator.ts";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const json = (obj: unknown): string => JSON.stringify(obj);

const errors = (content: string) =>
  validateLocaleJson(content).errors.filter((e) => e.severity === "error");

const warnings = (content: string) =>
  validateLocaleJson(content).errors.filter((e) => e.severity === "warning");

// ─────────────────────────────────────────────────────────────────────────────
// Valid messages — no errors expected
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — valid messages", () => {
  it("accepts plain strings", () => {
    const { valid } = validateLocaleJson(json({ H: { a: "Hello world" } }));
    expect(valid).toBe(true);
  });

  it("accepts simple {variable} interpolation", () => {
    const { valid } = validateLocaleJson(json({ H: { a: "Hi {name}!" } }));
    expect(valid).toBe(true);
  });

  it("accepts plural with all required categories", () => {
    const { valid } = validateLocaleJson(
      json({ H: { a: "{n, plural, one {# item} other {# items}}" } })
    );
    expect(valid).toBe(true);
  });

  it("accepts plural with =0 offset syntax", () => {
    const { valid } = validateLocaleJson(
      json({
        H: { a: "{n, plural, =0 {nothing} one {# thing} other {# things}}" },
      })
    );
    expect(valid).toBe(true);
  });

  it("accepts select with other category", () => {
    const { valid } = validateLocaleJson(
      json({
        H: { a: "{role, select, admin {Admin} user {User} other {Guest}}" },
      })
    );
    expect(valid).toBe(true);
  });

  it("accepts selectordinal with other category", () => {
    const { valid } = validateLocaleJson(
      json({
        H: {
          a: "{pos, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}",
        },
      })
    );
    expect(valid).toBe(true);
  });

  it("accepts closed rich-text tags", () => {
    const { valid } = validateLocaleJson(
      json({ H: { a: "Read <link>the docs</link>." } })
    );
    expect(valid).toBe(true);
  });

  it("accepts deeply nested ICU inside plural", () => {
    const { valid } = validateLocaleJson(
      json({
        H: {
          a: "{count, plural, one {Found <b>one result</b>} other {Found <b># results</b>}}",
        },
      })
    );
    expect(valid).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Brace errors
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — brace errors", () => {
  it("reports error for unclosed opening brace", () => {
    expect(errors(json({ H: { a: "Open {brace" } }))).toHaveLength(1);
  });

  it("flags the correct key for the brace error", () => {
    const errs = errors(json({ H: { a: "Open {brace" } }));
    expect(errs[0]?.key).toBe("H.a");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Plural errors
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — plural errors", () => {
  it("reports error when plural is missing 'other' category", () => {
    const errs = errors(json({ H: { a: "{n, plural, one {only one}}" } }));
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((e) => e.message.includes("other"))).toBe(true);
  });

  it("reports error when plural has no recognizable categories at all", () => {
    const errs = errors(json({ H: { a: "{n, plural, bad text}" } }));
    expect(errs.some((e) => e.message.includes("categories"))).toBe(true);
  });

  it("does not error on a well-formed plural", () => {
    const errs = errors(
      json({ H: { a: "{n, plural, one {# item} other {# items}}" } })
    );
    expect(errs).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Select errors
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — select errors", () => {
  it("reports error when select is missing 'other' category", () => {
    const errs = errors(json({ H: { a: "{s, select, a {A} b {B}}" } }));
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((e) => e.message.includes("other"))).toBe(true);
  });

  it("does not error on a well-formed select", () => {
    const errs = errors(
      json({ H: { a: "{role, select, admin {Admin} other {User}}" } })
    );
    expect(errs).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Rich-text tag errors
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — rich-text errors", () => {
  it("reports error for unclosed opening tag", () => {
    const errs = errors(json({ H: { a: "Click <link>here without end" } }));
    expect(errs).toHaveLength(1);
    expect(errs[0]?.message).toContain("<link>");
  });

  it("does not error on a properly closed tag", () => {
    const errs = errors(json({ H: { a: "Click <link>here</link>." } }));
    expect(errs).toHaveLength(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Key naming warnings
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — key naming warnings", () => {
  it("warns when a key contains whitespace", () => {
    const warns = warnings(json({ H: { "bad key": "value" } }));
    expect(warns.length).toBeGreaterThan(0);
    expect(warns.some((w) => w.message.includes("whitespace"))).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Statistics
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — statistics", () => {
  const FULL = json({
    H: {
      a: "Hi {name}!",
      b: "{n, plural, one {# item} other {# items}}",
      c: "{role, select, admin {Admin} other {Guest}}",
      d: "{pos, selectordinal, one {#st} other {#th}}",
      e: "Read <link>the docs</link>.",
      f: "Plain string",
    },
  });

  it("counts total messages correctly", () => {
    const { stats } = validateLocaleJson(FULL);
    expect(stats.total).toBe(6);
  });

  it("counts only true interpolations — not ICU category bodies", () => {
    // Only "Hi {name}!" has a real {variable} outside an ICU block
    const { stats } = validateLocaleJson(FULL);
    expect(stats.withInterpolation).toBe(1);
  });

  it("counts plural messages", () => {
    const { stats } = validateLocaleJson(FULL);
    // selectordinal does NOT match the /plural/ stat regex — only true plurals are counted
    expect(stats.withPlural).toBe(1);
  });

  it("counts select messages", () => {
    const { stats } = validateLocaleJson(FULL);
    expect(stats.withSelect).toBe(1);
  });

  it("counts rich-text messages", () => {
    const { stats } = validateLocaleJson(FULL);
    expect(stats.withRichText).toBe(1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Error handling — malformed input
// ─────────────────────────────────────────────────────────────────────────────

describe("validateLocaleJson — malformed input", () => {
  it("returns invalid result for non-JSON string", () => {
    const { valid, errors: errs } = validateLocaleJson("not json at all");
    expect(valid).toBe(false);
    expect(errs).toHaveLength(1);
    expect(errs[0]?.key).toBe("(root)");
  });

  it("returns invalid result for empty string", () => {
    const { valid } = validateLocaleJson("");
    expect(valid).toBe(false);
  });

  it("traverses nested namespaces correctly", () => {
    const nested = json({
      NS1: { key: "ok" },
      NS2: { deep: { val: "also ok" } },
    });
    const { valid, stats } = validateLocaleJson(nested);
    expect(valid).toBe(true);
    expect(stats.total).toBe(2);
  });
});
